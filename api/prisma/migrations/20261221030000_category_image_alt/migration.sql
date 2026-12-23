-- Add imageAlt column to Category (backward-compatible)
ALTER TABLE "Category"
  ADD COLUMN IF NOT EXISTS "imageAlt" TEXT;
