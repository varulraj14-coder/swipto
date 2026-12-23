import 'dotenv/config';
import * as fs from 'node:fs';
import * as path from 'node:path';
import sharp from 'sharp';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function norm(s: string | null | undefined): string {
  return String(s ?? '')
    .toLowerCase()
    .replace(/swipto\s+/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normSize(s: string | null | undefined): string {
  return String(s ?? '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/pellets?/g, 'pellets');
}

function nameMatches(manifestName: string, dbName: string, dbBrand: string | null): { ok: boolean; score: number; reason: string } {
  const mn = norm(manifestName);
  const dn = norm(dbName);
  if (mn === dn) return { ok: true, score: 1, reason: 'EXACT_NAME' };
  const mTokens = new Set(mn.split(' ').filter(Boolean));
  const dTokens = new Set(dn.split(' ').filter(Boolean));
  // If manifest omitted trailing word like "Chips" / "Biscuits" / "Cookies" / "Cream Biscuits", check subset match
  const overlap = Array.from(mTokens).filter((t) => dTokens.has(t));
  const ratioM = overlap.length / Math.max(1, mTokens.size);
  const ratioD = overlap.length / Math.max(1, dTokens.size);
  if (ratioM === 1 && ratioD >= 0.5) {
    return { ok: true, score: ratioD, reason: `SUBSET_MATCH(${overlap.length}/${dTokens.size})` };
  }
  // Check brand prefix stripped
  const b = norm(dbBrand);
  if (b && dn.startsWith(b + ' ') && norm(dn.slice(b.length)) === mn) {
    return { ok: true, score: 0.98, reason: 'EXACT_WITHOUT_BRAND' };
  }
  return { ok: false, score: Math.min(ratioM, ratioD), reason: `MISMATCH("${mn}" vs "${dn}")` };
}

async function main() {
  const rootDir = path.resolve(process.cwd(), '..');
  const manifest: Array<{
    suggestedSKU: string;
    category: string;
    name: string;
    size: string;
    file: string;
    status: string;
    check: string;
  }> = JSON.parse(fs.readFileSync(path.join(rootDir, 'catalogue.json'), 'utf8'));

  const dbProducts = await prisma.product.findMany({
    include: {
      category: { select: { name: true, slug: true } },
      subCategoryRef: { select: { name: true, slug: true } },
      images: { orderBy: { sortOrder: 'asc' } },
      variants: { orderBy: { sortOrder: 'asc' } },
    },
  });
  const bySku = new Map(dbProducts.filter((p) => p.sku).map((p) => [p.sku!, p]));

  const dryRun: any[] = [];
  let missingFiles = 0;
  let skuConflicts = 0;
  let nameMismatches = 0;
  let categoryMismatches = 0;
  let sizeMismatches = 0;
  let unknownSizeWarnings = 0;
  let matchedNew = 0;
  let matchedOgReplace = 0;
  let unexpectedExisting = 0;

  for (const entry of manifest) {
    const absFile = path.join(rootDir, entry.file);
    const exists = fs.existsSync(absFile);
    if (!exists) missingFiles++;

    let dims = '';
    let sizeBytes = 0;
    if (exists) {
      sizeBytes = fs.statSync(absFile).size;
      const m = await sharp(absFile).metadata();
      dims = `${m.width}x${m.height} ${m.format}`;
    }

    const dbProd = bySku.get(entry.suggestedSKU);
    if (!dbProd) {
      skuConflicts++;
      dryRun.push({ sku: entry.suggestedSKU, verdict: 'NO_DB_PRODUCT', entry });
      continue;
    }

    const nm = nameMatches(entry.name, dbProd.name, dbProd.brand);
    if (!nm.ok) nameMismatches++;

    const isOgReplace = entry.category === 'Oil replacements';
    const catOk = isOgReplace
      ? dbProd.category?.slug === 'cooking-oil-ghee'
      : norm(entry.category) === norm(dbProd.category?.name);
    if (!catOk) categoryMismatches++;

    const dbSize = normSize(dbProd.packSize);
    const mSize = normSize(entry.size);
    let sizeStatus = 'EXACT';
    if (!mSize) {
      sizeStatus = 'UNKNOWN_IN_MANIFEST';
      unknownSizeWarnings++;
    } else if (mSize !== dbSize) {
      sizeStatus = `MISMATCH(manifest=${entry.size},db=${dbProd.packSize})`;
      sizeMismatches++;
    }

    const hasExistingImg = dbProd.images.length > 0;
    let action = 'SKIP';
    if (!exists) action = 'MISSING_FILE';
    else if (!nm.ok || !catOk || sizeStatus.startsWith('MISMATCH')) action = 'REVIEW_CONFLICT';
    else if (isOgReplace) {
      action = 'OG_REPLACEMENT_CANDIDATE';
      matchedOgReplace++;
    } else if (!hasExistingImg) {
      action = 'ATTACH_MISSING';
      matchedNew++;
    } else {
      action = 'ALREADY_HAS_IMAGE';
      unexpectedExisting++;
    }

    dryRun.push({
      sku: entry.suggestedSKU,
      action,
      dbName: dbProd.name,
      dbBrand: dbProd.brand,
      dbCat: dbProd.category?.slug,
      dbPackSize: dbProd.packSize,
      manifestName: entry.name,
      manifestSize: entry.size,
      nameCheck: nm.reason,
      catOk,
      sizeStatus,
      dims,
      sizeKB: Math.round(sizeBytes / 1024),
      existingImg: dbProd.images[0]?.url ?? null,
    });
  }

  // Also check total DB products count & RG* count
  const rgCount = dbProducts.filter((p) => (p.sku ?? '').startsWith('RG')).length;
  console.log('\n=== DRY-RUN SUMMARY ===');
  console.log({
    manifestEntries: manifest.length,
    totalDbProducts: dbProducts.length,
    riceAndGrainsRG: rgCount,
    missingFiles,
    skuConflicts,
    nameMismatches,
    categoryMismatches,
    sizeMismatches,
    unknownSizeWarnings,
    matchedNew,
    matchedOgReplace,
    unexpectedExisting,
  });

  const issues = dryRun.filter(
    (d) =>
      d.action === 'REVIEW_CONFLICT' ||
      d.action === 'NO_DB_PRODUCT' ||
      d.action === 'MISSING_FILE' ||
      d.action === 'ALREADY_HAS_IMAGE',
  );
  if (issues.length) {
    console.log('\n--- ISSUES / CONFLICTS ---');
    for (const i of issues) console.log(JSON.stringify(i));
  }

  const subsetMatches = dryRun.filter((d) => d.nameCheck && d.nameCheck.startsWith('SUBSET_MATCH'));
  if (subsetMatches.length) {
    console.log(`\n--- SUBSET NAME MATCHES (${subsetMatches.length}) ---`);
    for (const s of subsetMatches) {
      console.log(`  ${s.sku}: manifest="${s.manifestName}" -> db="${s.dbName}" (${s.nameCheck})`);
    }
  }

  const outPath =
    'C:/Users/varul/.gemini/antigravity/brain/78a60dd3-253b-4709-818e-eb02cfda478d/scratch/dryrun_192.json';
  fs.writeFileSync(outPath, JSON.stringify(dryRun, null, 2), 'utf8');
  console.log(`\nFull dry-run saved to ${outPath}`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
