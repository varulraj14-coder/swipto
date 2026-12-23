-- AlterTable Product
ALTER TABLE "Product"
  ADD COLUMN IF NOT EXISTS "shortDescription" TEXT,
  ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
  ADD COLUMN IF NOT EXISTS "autoRecommendations" BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS "Product_isActive_status_idx" ON "Product"("isActive", "status");

-- CreateTable ProductVariant
CREATE TABLE IF NOT EXISTS "ProductVariant" (
  "id" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "sku" TEXT,
  "packSize" TEXT NOT NULL,
  "unit" TEXT,
  "pricePaise" INTEGER NOT NULL,
  "mrpPaise" INTEGER NOT NULL,
  "discountPercent" INTEGER,
  "stock" INTEGER NOT NULL DEFAULT 0,
  "image" TEXT,
  "isAvailable" BOOLEAN NOT NULL DEFAULT true,
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProductVariant_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProductVariant_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ProductVariant_productId_sortOrder_idx" ON "ProductVariant"("productId", "sortOrder");
CREATE INDEX IF NOT EXISTS "ProductVariant_productId_isDefault_idx" ON "ProductVariant"("productId", "isDefault");

-- CreateTable ProductHighlight
CREATE TABLE IF NOT EXISTS "ProductHighlight" (
  "id" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "icon" TEXT NOT NULL DEFAULT 'verified',
  "label" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "ProductHighlight_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProductHighlight_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ProductHighlight_productId_sortOrder_idx" ON "ProductHighlight"("productId", "sortOrder");

-- CreateTable ProductSpecification
CREATE TABLE IF NOT EXISTS "ProductSpecification" (
  "id" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "ProductSpecification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProductSpecification_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ProductSpecification_productId_sortOrder_idx" ON "ProductSpecification"("productId", "sortOrder");

-- CreateTable ProductOffer
CREATE TABLE IF NOT EXISTS "ProductOffer" (
  "id" TEXT NOT NULL,
  "productId" TEXT,
  "couponId" TEXT,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "couponCode" TEXT,
  "discountType" "CouponDiscountType",
  "discountValue" DOUBLE PRECISION,
  "minOrderPaise" INTEGER,
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProductOffer_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProductOffer_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ProductOffer_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ProductOffer_productId_isActive_sortOrder_idx" ON "ProductOffer"("productId", "isActive", "sortOrder");
CREATE INDEX IF NOT EXISTS "ProductOffer_couponId_idx" ON "ProductOffer"("couponId");

-- CreateTable RelatedProduct
CREATE TABLE IF NOT EXISTS "RelatedProduct" (
  "id" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "relatedProductId" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "RelatedProduct_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RelatedProduct_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "RelatedProduct_relatedProductId_fkey" FOREIGN KEY ("relatedProductId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "RelatedProduct_productId_relatedProductId_key" ON "RelatedProduct"("productId", "relatedProductId");
CREATE INDEX IF NOT EXISTS "RelatedProduct_productId_sortOrder_idx" ON "RelatedProduct"("productId", "sortOrder");

-- AlterTable OrderItem
ALTER TABLE "OrderItem"
  ADD COLUMN IF NOT EXISTS "variantId" TEXT,
  ADD COLUMN IF NOT EXISTS "variantLabel" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'OrderItem_variantId_fkey'
  ) THEN
    ALTER TABLE "OrderItem"
      ADD CONSTRAINT "OrderItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "OrderItem_variantId_idx" ON "OrderItem"("variantId");

-- AlterTable Review
ALTER TABLE "Review"
  ADD COLUMN IF NOT EXISTS "isVerifiedPurchase" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "isApproved" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "moderatedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "Review_productId_isApproved_createdAt_idx" ON "Review"("productId", "isApproved", "createdAt");

-- Backfill: create one default ProductVariant per existing Product if none exist
INSERT INTO "ProductVariant" (
  "id",
  "productId",
  "sku",
  "packSize",
  "unit",
  "pricePaise",
  "mrpPaise",
  "discountPercent",
  "stock",
  "image",
  "isAvailable",
  "isDefault",
  "sortOrder",
  "createdAt",
  "updatedAt"
)
SELECT
  'var_default_' || p."id",
  p."id",
  p."sku",
  COALESCE(NULLIF(TRIM(p."packSize"), ''), NULLIF(TRIM(CONCAT_WS(' ', p."weight", p."unit")), ''), '1 Unit'),
  p."unit",
  p."pricePaise",
  p."mrpPaise",
  CASE WHEN p."mrpPaise" > p."pricePaise" THEN ROUND(((p."mrpPaise" - p."pricePaise")::numeric / p."mrpPaise") * 100)::integer ELSE 0 END,
  p."stock",
  (SELECT pi."url" FROM "ProductImage" pi WHERE pi."productId" = p."id" ORDER BY pi."sortOrder" ASC LIMIT 1),
  p."stock" > 0,
  true,
  0,
  NOW(),
  NOW()
FROM "Product" p
WHERE NOT EXISTS (
  SELECT 1 FROM "ProductVariant" pv WHERE pv."productId" = p."id"
);
