-- Additive non-destructive columns for complete address location metadata
ALTER TABLE "CustomerAddress"
  ADD COLUMN IF NOT EXISTS "floor" TEXT,
  ADD COLUMN IF NOT EXISTS "formattedAddress" TEXT,
  ADD COLUMN IF NOT EXISTS "locationAccuracy" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "locationSource" TEXT,
  ADD COLUMN IF NOT EXISTS "confirmedAt" TIMESTAMP(3);
