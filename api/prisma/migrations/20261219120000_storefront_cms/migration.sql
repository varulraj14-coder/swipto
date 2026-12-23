-- CreateEnum
CREATE TYPE "BannerPlacementType" AS ENUM ('HERO_MAIN', 'SECONDARY_LEFT', 'SECONDARY_CENTER', 'SECONDARY_RIGHT', 'PROMO_STRIP');

-- CreateEnum
CREATE TYPE "HomepageSectionType" AS ENUM ('HERO_CAROUSEL', 'SECONDARY_BANNERS', 'CATEGORIES', 'PRODUCT_SECTION', 'PROMO_BANNER');

-- CreateEnum
CREATE TYPE "ProductSelectionType" AS ENUM ('MANUAL', 'CATEGORY', 'SUBCATEGORY', 'BEST_SELLING', 'RECENT', 'FEATURED', 'DISCOUNTED', 'UNDER_PRICE', 'TOP_RATED', 'BRAND');

-- AlterTable Product (additive nullable columns only)
ALTER TABLE "Product"
  ADD COLUMN IF NOT EXISTS "brand" TEXT,
  ADD COLUMN IF NOT EXISTS "sku" TEXT,
  ADD COLUMN IF NOT EXISTS "packSize" TEXT,
  ADD COLUMN IF NOT EXISTS "ingredients" TEXT,
  ADD COLUMN IF NOT EXISTS "storageInstructions" TEXT,
  ADD COLUMN IF NOT EXISTS "usageInstructions" TEXT,
  ADD COLUMN IF NOT EXISTS "manufacturer" TEXT;

-- AlterTable Banner (additive columns only; preserves existing sortOrder & images)
ALTER TABLE "Banner"
  ADD COLUMN IF NOT EXISTS "mobileImage" TEXT,
  ADD COLUMN IF NOT EXISTS "placement" "BannerPlacementType" NOT NULL DEFAULT 'HERO_MAIN',
  ADD COLUMN IF NOT EXISTS "mode" TEXT NOT NULL DEFAULT 'full_image',
  ADD COLUMN IF NOT EXISTS "badgeText" TEXT,
  ADD COLUMN IF NOT EXISTS "subtitle" TEXT,
  ADD COLUMN IF NOT EXISTS "description" TEXT,
  ADD COLUMN IF NOT EXISTS "ctaText" TEXT,
  ADD COLUMN IF NOT EXISTS "bgColor" TEXT,
  ADD COLUMN IF NOT EXISTS "textColor" TEXT,
  ADD COLUMN IF NOT EXISTS "buttonColor" TEXT,
  ADD COLUMN IF NOT EXISTS "altText" TEXT,
  ADD COLUMN IF NOT EXISTS "startsAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "endsAt" TIMESTAMP(3);

-- CreateTable BannerPlacement
CREATE TABLE "BannerPlacement" (
  "id" TEXT NOT NULL,
  "bannerId" TEXT NOT NULL,
  "slot" "BannerPlacementType" NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BannerPlacement_pkey" PRIMARY KEY ("id")
);

-- CreateTable HomepageSettings
CREATE TABLE "HomepageSettings" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL DEFAULT 'default',
  "headerConfig" JSONB NOT NULL,
  "carouselConfig" JSONB NOT NULL,
  "categoriesConfig" JSONB NOT NULL,
  "draftConfig" JSONB,
  "publishedVersionId" TEXT,
  "hasUnpublishedChanges" BOOLEAN NOT NULL DEFAULT false,
  "updatedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "HomepageSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable FooterSettings
CREATE TABLE "FooterSettings" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL DEFAULT 'default',
  "logoUrl" TEXT,
  "brandName" TEXT NOT NULL DEFAULT 'swipto',
  "description" TEXT NOT NULL DEFAULT 'Swipto is Chennai''s fastest 10-minute quick commerce store for fresh groceries, dairy, snacks, personal care, and electronics.',
  "contactEmail" TEXT,
  "contactPhone" TEXT,
  "socialLinks" JSONB NOT NULL DEFAULT '[]',
  "appLinks" JSONB NOT NULL DEFAULT '[]',
  "paymentBadges" JSONB NOT NULL DEFAULT '["UPI","Visa / Mastercard","RuPay","COD"]',
  "usefulLinks" JSONB NOT NULL DEFAULT '[]',
  "popularCategories" JSONB NOT NULL DEFAULT '[]',
  "supportLinks" JSONB NOT NULL DEFAULT '[]',
  "copyrightText" TEXT NOT NULL DEFAULT '© 2026 Swipto Commerce Pvt. Ltd. All rights reserved.',
  "legalText" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FooterSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable HomepageSection
CREATE TABLE "HomepageSection" (
  "id" TEXT NOT NULL,
  "internalName" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "subtitle" TEXT,
  "type" "HomepageSectionType" NOT NULL,
  "selectionType" "ProductSelectionType",
  "categoryId" TEXT,
  "subCategory" TEXT,
  "brand" TEXT,
  "maxPricePaise" INTEGER,
  "itemCount" INTEGER NOT NULL DEFAULT 12,
  "seeAllText" TEXT DEFAULT 'See All',
  "seeAllLink" TEXT,
  "bgColor" TEXT,
  "textColor" TEXT,
  "buttonText" TEXT,
  "buttonLink" TEXT,
  "couponCode" TEXT,
  "couponId" TEXT,
  "bannerImage" TEXT,
  "bannerMobileImage" TEXT,
  "displayOrder" INTEGER NOT NULL DEFAULT 0,
  "isVisible" BOOLEAN NOT NULL DEFAULT true,
  "isSystem" BOOLEAN NOT NULL DEFAULT false,
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "HomepageSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable HomepageSectionProduct
CREATE TABLE "HomepageSectionProduct" (
  "id" TEXT NOT NULL,
  "sectionId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "HomepageSectionProduct_pkey" PRIMARY KEY ("id")
);

-- CreateTable HomepageCategory
CREATE TABLE "HomepageCategory" (
  "id" TEXT NOT NULL,
  "categoryId" TEXT NOT NULL,
  "displayName" TEXT,
  "bgColor" TEXT NOT NULL DEFAULT '#EFFAF3',
  "isVisible" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "HomepageCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable HomepageVersion
CREATE TABLE "HomepageVersion" (
  "id" TEXT NOT NULL,
  "versionNumber" INTEGER NOT NULL,
  "label" TEXT,
  "snapshot" JSONB NOT NULL,
  "publishedById" TEXT,
  "publishedByName" TEXT,
  "isPublished" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "HomepageVersion_pkey" PRIMARY KEY ("id")
);

-- Indexes & Unique constraints
CREATE INDEX "Banner_placement_isActive_sortOrder_idx" ON "Banner"("placement", "isActive", "sortOrder");

CREATE UNIQUE INDEX "BannerPlacement_bannerId_key" ON "BannerPlacement"("bannerId");
CREATE INDEX "BannerPlacement_slot_sortOrder_idx" ON "BannerPlacement"("slot", "sortOrder");

CREATE UNIQUE INDEX "HomepageSettings_key_key" ON "HomepageSettings"("key");
CREATE UNIQUE INDEX "FooterSettings_key_key" ON "FooterSettings"("key");

CREATE INDEX "HomepageSection_isVisible_displayOrder_idx" ON "HomepageSection"("isVisible", "displayOrder");
CREATE INDEX "HomepageSection_type_displayOrder_idx" ON "HomepageSection"("type", "displayOrder");

CREATE UNIQUE INDEX "HomepageSectionProduct_sectionId_productId_key" ON "HomepageSectionProduct"("sectionId", "productId");
CREATE INDEX "HomepageSectionProduct_sectionId_sortOrder_idx" ON "HomepageSectionProduct"("sectionId", "sortOrder");

CREATE UNIQUE INDEX "HomepageCategory_categoryId_key" ON "HomepageCategory"("categoryId");
CREATE INDEX "HomepageCategory_isVisible_sortOrder_idx" ON "HomepageCategory"("isVisible", "sortOrder");

CREATE UNIQUE INDEX "HomepageVersion_versionNumber_key" ON "HomepageVersion"("versionNumber");
CREATE INDEX "HomepageVersion_createdAt_idx" ON "HomepageVersion"("createdAt");

-- Foreign keys
ALTER TABLE "BannerPlacement" ADD CONSTRAINT "BannerPlacement_bannerId_fkey" FOREIGN KEY ("bannerId") REFERENCES "Banner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HomepageSection" ADD CONSTRAINT "HomepageSection_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HomepageSectionProduct" ADD CONSTRAINT "HomepageSectionProduct_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "HomepageSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HomepageSectionProduct" ADD CONSTRAINT "HomepageSectionProduct_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HomepageCategory" ADD CONSTRAINT "HomepageCategory_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backward-compatible data backfill for existing Banner sortOrder placements (900001-900004)
UPDATE "Banner" SET "placement" = 'SECONDARY_LEFT' WHERE "sortOrder" = 900001;
UPDATE "Banner" SET "placement" = 'SECONDARY_CENTER' WHERE "sortOrder" = 900002;
UPDATE "Banner" SET "placement" = 'SECONDARY_RIGHT' WHERE "sortOrder" = 900003;
UPDATE "Banner" SET "placement" = 'PROMO_STRIP' WHERE "sortOrder" = 900004;

INSERT INTO "BannerPlacement" ("id", "bannerId", "slot", "sortOrder")
SELECT 'bp_' || "id", "id", "placement", "sortOrder"
FROM "Banner"
ON CONFLICT ("bannerId") DO NOTHING;
