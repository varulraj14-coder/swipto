-- Extend BannerPlacementType enum with HERO_CAROUSEL and SECONDARY_MIDDLE (backward-compatible)
ALTER TYPE "BannerPlacementType" ADD VALUE IF NOT EXISTS 'HERO_CAROUSEL';
ALTER TYPE "BannerPlacementType" ADD VALUE IF NOT EXISTS 'SECONDARY_MIDDLE';

-- Add explicit internal name and structured redirect fields to Banner
ALTER TABLE "Banner"
  ADD COLUMN IF NOT EXISTS "internalName" TEXT,
  ADD COLUMN IF NOT EXISTS "redirectType" TEXT,
  ADD COLUMN IF NOT EXISTS "redirectTargetId" TEXT;

-- Preserve all existing records; backfill internalName and switch active banners to full_image mode
UPDATE "Banner"
SET
  "internalName" = COALESCE(NULLIF(TRIM("internalName"), ''), "title"),
  "mode" = 'full_image',
  "redirectType" = COALESCE(
    "redirectType",
    CASE
      WHEN "link" IS NULL OR TRIM("link") = '' THEN 'INTERNAL_URL'
      WHEN "link" LIKE 'https://%' THEN 'EXTERNAL_URL'
      WHEN "link" = '/offers' THEN 'OFFERS'
      WHEN "link" LIKE '/search%' THEN 'SEARCH'
      WHEN "link" LIKE '/product/%' THEN 'PRODUCT'
      WHEN "link" LIKE '/category/%/%' THEN 'SUBCATEGORY'
      WHEN "link" LIKE '/category/%' THEN 'MAIN_CATEGORY'
      ELSE 'INTERNAL_URL'
    END
  )
WHERE "placement" IN ('HERO_MAIN', 'SECONDARY_LEFT', 'SECONDARY_CENTER', 'SECONDARY_RIGHT');

-- Update default carousel duration to 4000ms (4 seconds) if HomepageSettings exists
UPDATE "HomepageSettings"
SET "carouselConfig" = jsonb_set(COALESCE("carouselConfig"::jsonb, '{}'::jsonb), '{durationMs}', '4000'::jsonb, true)
WHERE "key" = 'default';
