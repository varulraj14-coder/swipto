import 'dotenv/config';
import * as fs from 'node:fs';
import * as path from 'node:path';
import sharp from 'sharp';
import { PrismaClient } from '@prisma/client';
import { slugifyFilename } from './shared';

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

function nameMatches(manifestName: string, dbName: string, dbBrand: string | null): boolean {
  const mn = norm(manifestName);
  const dn = norm(dbName);
  if (mn === dn) return true;
  const b = norm(dbBrand);
  if (b && dn.startsWith(b + ' ') && norm(dn.slice(b.length)) === mn) return true;
  const mTokens = new Set(mn.split(' ').filter(Boolean));
  const dTokens = new Set(dn.split(' ').filter(Boolean));
  const overlap = Array.from(mTokens).filter((t) => dTokens.has(t));
  return overlap.length / Math.max(1, mTokens.size) === 1 && overlap.length / Math.max(1, dTokens.size) >= 0.5;
}

const OG_FIX_NOTES: Record<string, string> = {
  OG002: 'Replaced defective label ("Sonflower" -> "Fortune Sunlite Sunflower Oil 1L"). Note: corrected mockup is a 1L bottle rather than pouch; confirm format with supplier photo before production.',
  OG006: 'Replaced defective label ("200 ml"/"Cooomat" -> "KLF Nirmal Coconut Oil 500ml"). Pending approval.',
  OG007: 'Replaced defective label ("590 ml" -> "Swipto Edible Coconut Oil 500ml"). Pending approval.',
  OG008: 'Replaced defective label ("Mbayam" -> "IDHAYAM Gingelly Oil 1L"). Pending approval.',
  OG012: 'Replaced defective Fortune Kachi Ghani Mustard Oil 1L label with clean pack mockup. Pending approval.',
  OG017: 'Replaced defective label ("SBSAME" -> "Swipto Cold Pressed Sesame Oil 1L"). Pending approval.',
};

async function main() {
  const rootDir = path.resolve(process.cwd(), '..');
  const webPublic = path.join(rootDir, 'web', 'public');
  const backupDir =
    'C:/Users/varul/.gemini/antigravity/brain/78a60dd3-253b-4709-818e-eb02cfda478d/scratch/og_backup';
  fs.mkdirSync(backupDir, { recursive: true });

  const manifest: Array<{
    suggestedSKU: string;
    category: string;
    name: string;
    size: string;
    file: string;
    status: string;
    check: string;
  }> = JSON.parse(fs.readFileSync(path.join(rootDir, 'catalogue.json'), 'utf8'));

  const progressPath = path.join(rootDir, 'catalogue-progress.json');
  const progress: Record<string, any> = fs.existsSync(progressPath)
    ? JSON.parse(fs.readFileSync(progressPath, 'utf8'))
    : {};
  const imageMeta: Record<string, any> = progress.imageMeta ?? {};

  const dbProducts = await prisma.product.findMany({
    include: {
      category: { select: { name: true, slug: true } },
      subCategoryRef: { select: { name: true, slug: true } },
      images: { orderBy: { sortOrder: 'asc' } },
      variants: { orderBy: { sortOrder: 'asc' } },
    },
  });
  const bySku = new Map(dbProducts.filter((p) => p.sku).map((p) => [p.sku!, p]));

  let attachedNew = 0;
  let correctedOg = 0;
  let skippedConflicts = 0;
  let skippedManualOrExisting = 0;
  const unknownSizeSkus: string[] = [];
  const subsetVerifiedSkus: string[] = [];

  for (const entry of manifest) {
    const sku = entry.suggestedSKU;
    const srcAbs = path.join(rootDir, entry.file);
    if (!fs.existsSync(srcAbs)) {
      console.error(`SKIP missing file: ${sku} -> ${srcAbs}`);
      skippedConflicts++;
      continue;
    }

    // Hard safety guard: never touch Rice & Grains!
    if (sku.startsWith('RG')) {
      skippedConflicts++;
      continue;
    }

    const dbProd = bySku.get(sku);
    if (!dbProd || !dbProd.category?.slug) {
      console.error(`SKIP no DB product for SKU: ${sku}`);
      skippedConflicts++;
      continue;
    }

    const isOgReplace = entry.category === 'Oil replacements';
    const catOk = isOgReplace
      ? dbProd.category.slug === 'cooking-oil-ghee'
      : norm(entry.category) === norm(dbProd.category.name);

    const nmOk = nameMatches(entry.name, dbProd.name, dbProd.brand);
    const mSize = normSize(entry.size);
    const dbSize = normSize(dbProd.packSize);
    const sizeConflict = mSize && mSize !== dbSize;

    if (!catOk || !nmOk || sizeConflict) {
      console.error(`SKIP conflict on ${sku}: catOk=${catOk} nmOk=${nmOk} sizeConflict=${sizeConflict}`);
      skippedConflicts++;
      continue;
    }

    if (norm(entry.name) !== norm(dbProd.name)) {
      subsetVerifiedSkus.push(sku);
    }
    if (!mSize) {
      unknownSizeSkus.push(sku);
    }

    // Verify image integrity via sharp (valid webp, non-zero dimensions)
    const meta = await sharp(srcAbs).metadata();
    if (!meta.width || !meta.height || meta.width < 200 || meta.height < 200) {
      console.error(`SKIP invalid/low-res image for ${sku}: ${meta.width}x${meta.height}`);
      skippedConflicts++;
      continue;
    }

    const catSlug = dbProd.category.slug;
    const destDir = path.join(webPublic, 'images', 'products', catSlug);
    fs.mkdirSync(destDir, { recursive: true });

    if (isOgReplace) {
      const existingUrl = dbProd.images[0]?.url ?? '';
      // Never overwrite manually uploaded external/S3/uploads image!
      if (existingUrl && !existingUrl.startsWith('/images/products/cooking-oil-ghee/')) {
        console.log(`SKIP ${sku}: manual/uploaded image preserved (${existingUrl})`);
        skippedManualOrExisting++;
        continue;
      }

      const targetRel =
        existingUrl ||
        `/images/products/${catSlug}/${sku}-${slugifyFilename(`${dbProd.name}-${dbProd.packSize ?? ''}`)}.webp`;
      const targetAbs = path.join(webPublic, targetRel.replace(/^\//, ''));

      if (fs.existsSync(targetAbs)) {
        fs.copyFileSync(targetAbs, path.join(backupDir, path.basename(targetAbs)));
      }
      // Ensure consistent 1000x1000 pure-white WebP
      if (meta.width === 1000 && meta.height === 1000 && meta.format === 'webp') {
        fs.copyFileSync(srcAbs, targetAbs);
      } else {
        await sharp(srcAbs)
          .flatten({ background: { r: 255, g: 255, b: 255 } })
          .resize(1000, 1000, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
          .webp({ quality: 88 })
          .toFile(targetAbs);
      }

      if (dbProd.images.length === 0) {
        await prisma.productImage.create({
          data: { productId: dbProd.id, url: targetRel, sortOrder: 0 },
        });
      } else {
        await prisma.productImage.update({
          where: { id: dbProd.images[0].id },
          data: { url: targetRel },
        });
      }
      await prisma.productVariant.updateMany({
        where: { productId: dbProd.id, isDefault: true },
        data: { image: targetRel },
      });

      imageMeta[sku] = {
        sourceType: 'AI_MOCKUP_CORRECTED',
        aiGenerated: true,
        status: 'AI_MOCKUP_CORRECTED_PENDING_APPROVAL',
        approvalStatus: 'PENDING_APPROVAL',
        replacedDefective: true,
        reviewNote: OG_FIX_NOTES[sku] ?? 'Replaced defective AI mockup; pending approval.',
        sourceFile: entry.file,
        url: targetRel,
        dimensions: `${meta.width}x${meta.height}`,
        updatedAt: new Date().toISOString(),
      };
      correctedOg++;
      continue;
    }

    // Missing image slot
    if (dbProd.images.length > 0) {
      skippedManualOrExisting++;
      continue;
    }

    const destFilename = `${sku}-${slugifyFilename(`${dbProd.name}-${dbProd.packSize ?? ''}`)}.webp`;
    const targetRel = `/images/products/${catSlug}/${destFilename}`;
    const targetAbs = path.join(destDir, destFilename);

    if (meta.width === 1000 && meta.height === 1000 && meta.format === 'webp') {
      fs.copyFileSync(srcAbs, targetAbs);
    } else {
      await sharp(srcAbs)
        .flatten({ background: { r: 255, g: 255, b: 255 } })
        .resize(1000, 1000, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
        .webp({ quality: 88 })
        .toFile(targetAbs);
    }

    await prisma.productImage.create({
      data: { productId: dbProd.id, url: targetRel, sortOrder: 0 },
    });
    await prisma.productVariant.updateMany({
      where: { productId: dbProd.id, isDefault: true, image: null },
      data: { image: targetRel },
    });

    const isUnknownSize = !mSize;
    const isSubset = subsetVerifiedSkus.includes(sku);
    imageMeta[sku] = {
      sourceType: 'AI_MOCKUP',
      aiGenerated: true,
      status: 'AI_MOCKUP_PENDING_APPROVAL',
      approvalStatus: 'PENDING_APPROVAL',
      unknownSizeInManifest: isUnknownSize,
      subsetNameMatch: isSubset,
      reviewNote: isUnknownSize
        ? 'Pack size not specified in original list — verify actual packaging weight and replace with approved supplier photo before production.'
        : isSubset
          ? 'Name matched by subset (e.g. shortened snack label) — verify label before production.'
          : 'AI-generated development mockup — replace with approved supplier photo before production launch.',
      sourceFile: entry.file,
      url: targetRel,
      dimensions: `${meta.width}x${meta.height}`,
      updatedAt: new Date().toISOString(),
    };
    attachedNew++;
  }

  // Save updated imageMeta immediately
  progress.updatedAt = new Date().toISOString();
  progress.imageMeta = imageMeta;
  progress.lastBatch192Integration = {
    executedAt: new Date().toISOString(),
    attachedNew,
    correctedOg,
    skippedConflicts,
    skippedManualOrExisting,
    unknownSizeCount: unknownSizeSkus.length,
    subsetNameMatchCount: subsetVerifiedSkus.length,
    unknownSizeSkus,
    subsetVerifiedSkus,
    ogBackupDir: backupDir,
  };
  fs.writeFileSync(progressPath, JSON.stringify(progress, null, 2), 'utf8');

  // Verify Rice & Grains intact (all 45 RG* products)
  const rgProds = await prisma.product.findMany({
    where: { sku: { startsWith: 'RG' } },
    include: { images: true },
  });
  const rgWithImgs = rgProds.filter((p) => p.images.length > 0).length;
  const grocery254 = await prisma.product.findMany({
    where: {
      OR: ['AF', 'DP', 'OG', 'SM', 'SS', 'DF', 'BF', 'SB', 'TC', 'PS', 'CE'].map((prefix) => ({
        sku: { startsWith: prefix },
      })),
    },
    include: { images: true },
  });
  const g254WithImgs = grocery254.filter((p) => p.images.length > 0).length;

  console.log('\n=== INTEGRATION RESULT ===');
  console.log({
    attachedNew,
    correctedOg,
    skippedConflicts,
    skippedManualOrExisting,
    unknownSizeFlagged: unknownSizeSkus.length,
    subsetNameMatches: subsetVerifiedSkus.length,
    grocery254WithImages: `${g254WithImgs}/${grocery254.length}`,
    riceGrainsRGWithImages: `${rgWithImgs}/${rgProds.length}`,
    totalTarget299WithImages: `${g254WithImgs + rgWithImgs}/${grocery254.length + rgProds.length}`,
  });

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
