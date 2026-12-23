import 'dotenv/config';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { PrismaClient } from '@prisma/client';
import {
  seedCategoryCatalogue,
  type CategoryCatalogueFile,
  type SeedCategoryResult,
} from './shared';
import { attaFlourRavaCatalogue } from './02-atta-flour-rava';
import { dalPulsesCatalogue } from './03-dal-pulses';
import { cookingOilGheeCatalogue } from './04-cooking-oil-ghee';
import { spicesMasalaCatalogue } from './05-spices-masala';
import { saltSugarJaggeryCatalogue } from './06-salt-sugar-jaggery';
import { dryFruitsNutsCatalogue } from './07-dry-fruits-nuts';
import { breakfastInstantFoodsCatalogue } from './08-breakfast-instant-foods';
import { snacksBiscuitsCatalogue } from './09-snacks-biscuits';
import { teaCoffeeBeveragesCatalogue } from './10-tea-coffee-beverages';
import { picklesSaucesSpreadsCatalogue } from './11-pickles-sauces-spreads';
import { cookingEssentialsCatalogue } from './12-cooking-essentials';

export const ALL_CATALOGUES: CategoryCatalogueFile[] = [
  attaFlourRavaCatalogue,
  dalPulsesCatalogue,
  cookingOilGheeCatalogue,
  spicesMasalaCatalogue,
  saltSugarJaggeryCatalogue,
  dryFruitsNutsCatalogue,
  breakfastInstantFoodsCatalogue,
  snacksBiscuitsCatalogue,
  teaCoffeeBeveragesCatalogue,
  picklesSaucesSpreadsCatalogue,
  cookingEssentialsCatalogue,
];

function csvEscape(val: string | number | boolean | null | undefined): string {
  const s = val == null ? '' : String(val);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

async function main() {
  const args = process.argv.slice(2);
  const categoryArg = args.find((a) => a.startsWith('--category='));
  const targetSlug = categoryArg ? categoryArg.split('=')[1].trim() : null;

  const selected = targetSlug
    ? ALL_CATALOGUES.filter((c) => c.categorySlug === targetSlug)
    : ALL_CATALOGUES;

  if (selected.length === 0) {
    console.error(`Unknown --category="${targetSlug}". Available: ${ALL_CATALOGUES.map((c) => c.categorySlug).join(', ')}`);
    process.exit(1);
  }

  const prisma = new PrismaClient();
  const results: SeedCategoryResult[] = [];

  try {
    console.log(`\n=== Swipto Grocery Catalogue Seed (${selected.length} categories) ===`);
    for (const cat of selected) {
      const res = await seedCategoryCatalogue(prisma, cat);
      results.push(res);
      console.log(
        `[${res.batchLabel}] ${res.categoryName} (${res.categorySlug}): ` +
          `defined=${res.totalDefined}, created=${res.created}, skipped=${res.skippedExisting}, ` +
          `imagesAttached=${res.imagesAttached}, imagesMissing=${res.imagesMissing}, ` +
          `relatedLinks=${res.relatedLinksCreated}`,
      );
    }

    const totalDefined = results.reduce((s, r) => s + r.totalDefined, 0);
    const totalCreated = results.reduce((s, r) => s + r.created, 0);
    const totalSkipped = results.reduce((s, r) => s + r.skippedExisting, 0);
    const totalImages = results.reduce((s, r) => s + r.imagesAttached, 0);
    const totalMissing = results.reduce((s, r) => s + r.imagesMissing, 0);
    const totalRelated = results.reduce((s, r) => s + r.relatedLinksCreated, 0);

    // Verify Rice & Grains untouched
    const rgCount = await prisma.product.count({
      where: { sku: { startsWith: 'RG' } },
    });

    console.log('\n--- SUMMARY ---');
    console.log(`Defined: ${totalDefined} | Created: ${totalCreated} | Skipped (existing): ${totalSkipped}`);
    console.log(`Images attached: ${totalImages} | Missing images: ${totalMissing} | Related links: ${totalRelated}`);
    console.log(`Rice & Grains guard check (RG* SKUs): ${rgCount} products intact`);

    // Write progress JSON + CSV when running full catalogue
    if (!targetSlug) {
      const rootDir = path.resolve(process.cwd(), '..');
      const progressPath = path.join(rootDir, 'catalogue-progress.json');
      const existingProgress: Record<string, any> = fs.existsSync(progressPath)
        ? JSON.parse(fs.readFileSync(progressPath, 'utf8'))
        : {};

      const updatedProgress = {
        updatedAt: new Date().toISOString(),
        riceAndGrainsUntouchedCount: rgCount,
        summary: {
          categoriesTotal: results.length,
          subcategoriesTotal: results.reduce((s, r) => s + r.subcategoriesFound, 0),
          productsDefined: totalDefined,
          productsCreatedLastRun: totalCreated,
          productsSkippedLastRun: totalSkipped,
          imagesAttached: totalImages,
          imagesMissing: totalMissing,
          verifyFlaggedCount: results.reduce((s, r) => s + r.verifyFlaggedSkus.length, 0),
        },
        batches: results.map((r) => ({
          batchLabel: r.batchLabel,
          categorySlug: r.categorySlug,
          categoryName: r.categoryName,
          subcategoriesFound: r.subcategoriesFound,
          totalDefined: r.totalDefined,
          createdLastRun: r.created,
          skippedExistingLastRun: r.skippedExisting,
          imagesAttached: r.imagesAttached,
          imagesMissing: r.imagesMissing,
          missingImageSkus: r.missingImageSkus,
          verifyFlaggedSkus: r.verifyFlaggedSkus,
          imageStatus: r.imagesMissing === 0 ? 'IMAGES_PRESENT' : 'PENDING_IMAGES',
        })),
        imageMeta: existingProgress.imageMeta ?? {},
      };
      fs.writeFileSync(progressPath, JSON.stringify(updatedProgress, null, 2), 'utf8');

      // Export CSV from DB
      const rows = await prisma.product.findMany({
        where: { sku: { in: ALL_CATALOGUES.flatMap((c) => c.products.map((p) => p.sku)) } },
        include: {
          category: { select: { name: true, slug: true } },
          subCategoryRef: { select: { name: true, slug: true } },
          images: { orderBy: { sortOrder: 'asc' }, take: 1 },
        },
        orderBy: [{ sku: 'asc' }],
      });

      const defBySku = new Map(ALL_CATALOGUES.flatMap((c) => c.products.map((p) => [p.sku, p])));
      const csvHeader = [
        'SKU',
        'Product Name',
        'Brand',
        'Category',
        'Subcategory',
        'Pack Size',
        'MRP (INR)',
        'Selling Price (INR)',
        'Discount %',
        'Stock',
        'Status',
        'Image Path',
        'Image Source Status',
        'Verify Pack Size',
        'Verify Pricing',
        'Verify Category',
      ];
      const csvLines = [csvHeader.join(',')];
      for (const row of rows) {
        const def = defBySku.get(row.sku ?? '');
        const imgUrl = row.images[0]?.url ?? '';
        const meta = (updatedProgress.imageMeta as Record<string, any>)[row.sku ?? ''];
        const imgStatus = !imgUrl
          ? 'MISSING'
          : meta?.status ?? 'PRESENT_UNCLASSIFIED';
        csvLines.push(
          [
            row.sku,
            row.name,
            row.brand,
            row.category?.name ?? '',
            row.subCategoryRef?.name ?? row.subCategory ?? '',
            row.packSize ?? '',
            (row.mrpPaise / 100).toFixed(2),
            (row.pricePaise / 100).toFixed(2),
            row.discountPercent,
            row.stock,
            row.status,
            imgUrl,
            imgStatus,
            Boolean(def?.verifyPackSize),
            Boolean(def?.verifyPricing),
            Boolean(def?.verifyCategory),
          ]
            .map(csvEscape)
            .join(','),
        );
      }
      fs.writeFileSync(path.join(rootDir, 'catalogue-report.csv'), csvLines.join('\n'), 'utf8');
      console.log(`Updated ${progressPath} and catalogue-report.csv`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
