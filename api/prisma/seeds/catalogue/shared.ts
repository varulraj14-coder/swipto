import * as fs from 'node:fs';
import * as path from 'node:path';
import type { PrismaClient } from '@prisma/client';

export interface CatalogueProductDef {
  sku: string;
  name: string;
  brand: string;
  subSlug: string;
  productType: string;
  packagingType: string;
  packSize: string;
  weight: string;
  unit: string;
  mrp: number;
  price: number;
  stock: number;
  storage: string;
  uses: string;
  shortDescription?: string;
  description?: string;
  tamilAliases: string[];
  extraTags?: string[];
  verifyPackSize?: boolean;
  verifyCategory?: boolean;
  verifyPricing?: boolean;
}

export interface CategoryCatalogueFile {
  categorySlug: string;
  categoryName: string;
  skuPrefix: string;
  batchLabel: string;
  defaultStorage: string;
  products: CatalogueProductDef[];
}

export function slugifyFilename(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function buildShortDescription(p: CatalogueProductDef, categoryName: string): string {
  if (p.shortDescription) return p.shortDescription;
  return `${p.brand} ${p.name} (${p.packSize}) packed in a ${p.packagingType.toLowerCase()} for everyday ${categoryName.toLowerCase()} needs and quick home delivery across Tamil Nadu.`;
}

export function buildDetailedDescription(p: CatalogueProductDef, categoryName: string): string {
  if (p.description) return p.description;
  return `${p.name} from ${p.brand} is a pantry staple under ${categoryName}, supplied in a convenient ${p.packSize} ${p.packagingType.toLowerCase()} for clean kitchen storage. Suitable for ${p.uses.toLowerCase()}, it fits everyday South Indian and Indian home cooking with reliable freshness and easy portioning. ${p.storage} Development sample listing: please verify final brand packaging, pack size, MRP, shelf life, and manufacturer details before live production publishing.`;
}

export function buildProductTags(p: CatalogueProductDef, categoryName: string, subName: string): string[] {
  const tokens = new Set<string>([
    p.sku.toLowerCase(),
    p.brand.toLowerCase(),
    p.name.toLowerCase(),
    p.productType.toLowerCase(),
    categoryName.toLowerCase(),
    subName.toLowerCase(),
    ...p.tamilAliases.map((t) => t.toLowerCase()),
    ...(p.extraTags ?? []).map((t) => t.toLowerCase()),
  ]);
  for (const w of `${p.name} ${p.brand} ${subName}`.toLowerCase().split(/[^a-z0-9]+/)) {
    if (w.length >= 3) tokens.add(w);
  }
  return Array.from(tokens).filter(Boolean);
}

export function findExistingProductImage(categorySlug: string, sku: string): string | null {
  const dir = path.resolve(process.cwd(), '..', 'web', 'public', 'images', 'products', categorySlug);
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir);
  const lowerSku = sku.toLowerCase();
  const match = files.find(
    (f) => f.toLowerCase().startsWith(lowerSku) && /\.(webp|png|jpe?g)$/i.test(f),
  );
  return match ? `/images/products/${categorySlug}/${match}` : null;
}

export interface SeedCategoryResult {
  categorySlug: string;
  categoryName: string;
  batchLabel: string;
  subcategoriesFound: number;
  totalDefined: number;
  created: number;
  skippedExisting: number;
  imagesAttached: number;
  imagesMissing: number;
  relatedLinksCreated: number;
  missingImageSkus: string[];
  verifyFlaggedSkus: string[];
}

export async function seedCategoryCatalogue(
  prisma: PrismaClient,
  cat: CategoryCatalogueFile,
): Promise<SeedCategoryResult> {
  // Never touch Rice & Grains!
  if (cat.categorySlug === 'rice-grains') {
    throw new Error('Safety guard: seedCategoryCatalogue must never modify rice-grains.');
  }

  const mainCat = await prisma.category.findUnique({
    where: { slug: cat.categorySlug },
    include: { subCategories: true },
  });
  if (!mainCat) {
    throw new Error(`Main category not found in DB: ${cat.categorySlug}`);
  }

  const subBySlug = new Map(mainCat.subCategories.map((s) => [s.slug, s]));
  const idBySku = new Map<string, string>();
  const skusBySub = new Map<string, string[]>();

  let created = 0;
  let skippedExisting = 0;
  let imagesAttached = 0;
  let imagesMissing = 0;
  const missingImageSkus: string[] = [];
  const verifyFlaggedSkus: string[] = [];

  for (let idx = 0; idx < cat.products.length; idx++) {
    const p = cat.products[idx];
    const subCat = subBySlug.get(p.subSlug);
    if (!subCat) {
      throw new Error(`Subcategory "${p.subSlug}" not found under "${cat.categorySlug}" for ${p.sku}`);
    }

    const list = skusBySub.get(p.subSlug) ?? [];
    list.push(p.sku);
    skusBySub.set(p.subSlug, list);

    if (p.verifyPackSize || p.verifyCategory || p.verifyPricing) {
      verifyFlaggedSkus.push(p.sku);
    }

    const existingImg = findExistingProductImage(cat.categorySlug, p.sku);
    if (existingImg) imagesAttached++;
    else {
      imagesMissing++;
      missingImageSkus.push(p.sku);
    }

    const existing = await prisma.product.findFirst({ where: { sku: p.sku } });
    if (existing) {
      // Idempotent: NEVER overwrite admin-edited prices, stock, or manually uploaded photos!
      idBySku.set(p.sku, existing.id);
      if (existingImg) {
        const imgCount = await prisma.productImage.count({ where: { productId: existing.id } });
        if (imgCount === 0) {
          await prisma.productImage.create({
            data: { productId: existing.id, url: existingImg, sortOrder: 0 },
          });
          await prisma.productVariant.updateMany({
            where: { productId: existing.id, isDefault: true, image: null },
            data: { image: existingImg },
          });
        }
      }
      skippedExisting++;
      continue;
    }

    const mrpPaise = Math.round(p.mrp * 100);
    const pricePaise = Math.min(mrpPaise, Math.round(p.price * 100));
    const discountPercent =
      mrpPaise > pricePaise ? Math.round(((mrpPaise - pricePaise) / mrpPaise) * 100) : 0;

    const highlights = [
      { icon: 'verified', label: 'Brand', value: p.brand },
      { icon: 'eco', label: 'Product Type', value: p.productType },
      { icon: 'inventory_2', label: 'Net Quantity', value: p.packSize },
      { icon: 'sparkles', label: 'Packaging', value: p.packagingType },
    ];

    const specs = [
      { label: 'Brand', value: p.brand },
      { label: 'Product Name', value: p.name },
      { label: 'Product Type', value: p.productType },
      { label: 'Net Quantity', value: p.packSize },
      { label: 'Packaging Type', value: p.packagingType },
      { label: 'Suitable Uses', value: p.uses },
      { label: 'Storage Instructions', value: p.storage || cat.defaultStorage },
      { label: 'Country of Origin', value: 'India' },
      {
        label: 'Disclaimer',
        value:
          'Development sample listing. Verify final packaging, pack size, MRP, stock, shelf life, manufacturer details, and nutritional information before production publishing.',
      },
    ];

    const row = await prisma.product.create({
      data: {
        name: p.name,
        shortDescription: buildShortDescription(p, cat.categoryName),
        description: buildDetailedDescription(p, cat.categoryName),
        status: 'PUBLISHED',
        autoRecommendations: true,
        categoryId: mainCat.id,
        subCategoryId: subCat.id,
        subCategory: subCat.name,
        brand: p.brand,
        sku: p.sku,
        packSize: p.packSize,
        weight: p.weight,
        unit: p.unit,
        netQuantity: p.packSize,
        pricePaise,
        mrpPaise,
        discountPercent,
        stock: p.stock,
        lowStockThreshold: 5,
        displayOrder: idx,
        tags: buildProductTags(p, cat.categoryName, subCat.name),
        storageInstructions: p.storage || cat.defaultStorage,
        countryOfOrigin: 'India',
        isActive: true,
        isFeatured: idx < 2,
        isVegetarian: true,
        isHomePage: idx < 2,
        ratingAvg: 0,
        ratingCount: 0,
        soldCount: 0,
        highlights: highlights.map((h) => ({ label: h.label, value: h.value })),
        information: specs,
        offers: [],
        images: existingImg
          ? { create: [{ url: existingImg, sortOrder: 0 }] }
          : undefined,
        variants: {
          create: [
            {
              sku: p.sku,
              packSize: p.packSize,
              unit: p.unit,
              pricePaise,
              mrpPaise,
              discountPercent,
              stock: p.stock,
              image: existingImg,
              isAvailable: true,
              isDefault: true,
              sortOrder: 0,
            },
          ],
        },
        highlightItems: {
          create: highlights.map((h, i) => ({
            icon: h.icon,
            label: h.label,
            value: h.value,
            sortOrder: i,
          })),
        },
        specifications: {
          create: specs.map((s, i) => ({
            label: s.label,
            value: s.value,
            sortOrder: i,
          })),
        },
      },
    });
    idBySku.set(p.sku, row.id);
    created++;
  }

  // Link same-subcategory peer products idempotently
  let relatedLinksCreated = 0;
  for (const skuList of skusBySub.values()) {
    for (const sku of skuList) {
      const pid = idBySku.get(sku);
      if (!pid) continue;
      const existingCount = await prisma.relatedProduct.count({ where: { productId: pid } });
      if (existingCount > 0) continue;
      const peerIds = skuList
        .filter((s) => s !== sku)
        .map((s) => idBySku.get(s))
        .filter((x): x is string => Boolean(x));
      for (let i = 0; i < peerIds.length; i++) {
        await prisma.relatedProduct.create({
          data: { productId: pid, relatedProductId: peerIds[i], sortOrder: i },
        });
        relatedLinksCreated++;
      }
    }
  }

  return {
    categorySlug: cat.categorySlug,
    categoryName: cat.categoryName,
    batchLabel: cat.batchLabel,
    subcategoriesFound: mainCat.subCategories.length,
    totalDefined: cat.products.length,
    created,
    skippedExisting,
    imagesAttached,
    imagesMissing,
    relatedLinksCreated,
    missingImageSkus,
    verifyFlaggedSkus,
  };
}
