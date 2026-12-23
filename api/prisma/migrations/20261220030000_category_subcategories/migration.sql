-- AlterTable Category (additive backward-compatible columns)
ALTER TABLE "Category"
  ADD COLUMN IF NOT EXISTS "description" TEXT,
  ADD COLUMN IF NOT EXISTS "backgroundColor" TEXT DEFAULT '#EFFAF3',
  ADD COLUMN IF NOT EXISTS "isArchived" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "showOnHomepage" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "showInNavigation" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "seoTitle" TEXT,
  ADD COLUMN IF NOT EXISTS "seoDescription" TEXT;

-- AlterTable Product (additive backward-compatible columns; preserves legacy subCategory text)
ALTER TABLE "Product"
  ADD COLUMN IF NOT EXISTS "subCategoryId" TEXT,
  ADD COLUMN IF NOT EXISTS "maxPurchaseQty" INTEGER,
  ADD COLUMN IF NOT EXISTS "isFeatured" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "isVegetarian" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "displayOrder" INTEGER NOT NULL DEFAULT 0;

-- CreateTable CategoryPageSettings
CREATE TABLE IF NOT EXISTS "CategoryPageSettings" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL DEFAULT 'default',
  "publishedConfig" JSONB NOT NULL,
  "draftConfig" JSONB,
  "hasUnpublishedChanges" BOOLEAN NOT NULL DEFAULT false,
  "updatedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CategoryPageSettings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CategoryPageSettings_key_key" ON "CategoryPageSettings"("key");

-- Indexes
CREATE INDEX IF NOT EXISTS "Category_parentCategoryId_isActive_sortOrder_idx" ON "Category"("parentCategoryId", "isActive", "sortOrder");
CREATE INDEX IF NOT EXISTS "Category_isArchived_isActive_idx" ON "Category"("isArchived", "isActive");

CREATE INDEX IF NOT EXISTS "Product_subCategoryId_isActive_idx" ON "Product"("subCategoryId", "isActive");
CREATE INDEX IF NOT EXISTS "Product_categoryId_stock_idx" ON "Product"("categoryId", "stock");
CREATE INDEX IF NOT EXISTS "Product_categoryId_pricePaise_idx" ON "Product"("categoryId", "pricePaise");
CREATE INDEX IF NOT EXISTS "Product_categoryId_discountPercent_idx" ON "Product"("categoryId", "discountPercent");
CREATE INDEX IF NOT EXISTS "Product_categoryId_displayOrder_idx" ON "Product"("categoryId", "displayOrder");

-- Foreign key Product.subCategoryId -> Category.id
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Product_subCategoryId_fkey'
  ) THEN
    ALTER TABLE "Product"
      ADD CONSTRAINT "Product_subCategoryId_fkey"
      FOREIGN KEY ("subCategoryId") REFERENCES "Category"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- Safe idempotent backfill of legacy Product.subCategory text values into relational Category records
-- (Creates child Category rows only for unambiguous non-empty values; preserves Product.subCategory text.)
WITH distinct_subs AS (
  SELECT DISTINCT
    p."categoryId" AS parent_id,
    TRIM(p."subCategory") AS sub_name,
    c."slug" AS parent_slug,
    c."image" AS parent_image
  FROM "Product" p
  JOIN "Category" c ON c."id" = p."categoryId"
  WHERE p."subCategory" IS NOT NULL
    AND TRIM(p."subCategory") <> ''
    AND LOWER(TRIM(p."subCategory")) <> 'all'
    AND p."subCategoryId" IS NULL
)
INSERT INTO "Category" (
  "id", "name", "slug", "image", "parentCategoryId", "isActive", "showOnHomepage", "showInNavigation", "sortOrder", "createdAt", "updatedAt"
)
SELECT
  'sub_' || md5(parent_id || ':' || LOWER(sub_name)),
  sub_name,
  LOWER(REGEXP_REPLACE(parent_slug || '-' || sub_name, '[^a-zA-Z0-9]+', '-', 'g')),
  parent_image,
  parent_id,
  true,
  false,
  true,
  0,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM distinct_subs
ON CONFLICT ("slug") DO NOTHING;

-- Link Product.subCategoryId to matching child Category under the same parent
UPDATE "Product" p
SET "subCategoryId" = sub."id"
FROM "Category" sub
WHERE p."subCategoryId" IS NULL
  AND p."subCategory" IS NOT NULL
  AND TRIM(p."subCategory") <> ''
  AND sub."parentCategoryId" = p."categoryId"
  AND LOWER(TRIM(sub."name")) = LOWER(TRIM(p."subCategory"));
