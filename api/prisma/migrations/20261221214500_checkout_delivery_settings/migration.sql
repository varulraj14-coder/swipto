-- AlterTable CustomerAddress
ALTER TABLE "CustomerAddress"
  ADD COLUMN IF NOT EXISTS "recipientName" TEXT,
  ADD COLUMN IF NOT EXISTS "houseNo" TEXT,
  ADD COLUMN IF NOT EXISTS "buildingName" TEXT,
  ADD COLUMN IF NOT EXISTS "area" TEXT,
  ADD COLUMN IF NOT EXISTS "landmark" TEXT,
  ADD COLUMN IF NOT EXISTS "state" TEXT;

-- AlterTable OrderAddressSnapshot
ALTER TABLE "OrderAddressSnapshot"
  ADD COLUMN IF NOT EXISTS "recipientName" TEXT,
  ADD COLUMN IF NOT EXISTS "houseNo" TEXT,
  ADD COLUMN IF NOT EXISTS "buildingName" TEXT,
  ADD COLUMN IF NOT EXISTS "area" TEXT,
  ADD COLUMN IF NOT EXISTS "landmark" TEXT,
  ADD COLUMN IF NOT EXISTS "state" TEXT;

-- AlterTable Order
ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "productDiscountPaise" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "distanceFeePaise" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "handlingFeePaise" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "platformFeePaise" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "deliveryInstructions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "deliveryNote" TEXT,
  ADD COLUMN IF NOT EXISTS "deliveryZoneName" TEXT,
  ADD COLUMN IF NOT EXISTS "estimatedDeliveryMinutes" INTEGER,
  ADD COLUMN IF NOT EXISTS "estimatedArrivalAt" TIMESTAMP(3);

-- CreateTable DeliverySettings
CREATE TABLE IF NOT EXISTS "DeliverySettings" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL DEFAULT 'default',
  "storeName" TEXT NOT NULL DEFAULT 'Swipto Dark Store',
  "storeLat" DOUBLE PRECISION NOT NULL DEFAULT 13.0067,
  "storeLng" DOUBLE PRECISION NOT NULL DEFAULT 80.2572,
  "restrictByPincode" BOOLEAN NOT NULL DEFAULT false,
  "serviceablePincodes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "restrictByRadius" BOOLEAN NOT NULL DEFAULT false,
  "maxDeliveryRadiusKm" DOUBLE PRECISION NOT NULL DEFAULT 10,
  "deliveryFeeEnabled" BOOLEAN NOT NULL DEFAULT true,
  "standardDeliveryFeePaise" INTEGER NOT NULL DEFAULT 4000,
  "freeDeliveryThresholdPaise" INTEGER NOT NULL DEFAULT 29900,
  "minOrderValuePaise" INTEGER NOT NULL DEFAULT 0,
  "handlingFeeEnabled" BOOLEAN NOT NULL DEFAULT false,
  "handlingFeePaise" INTEGER NOT NULL DEFAULT 500,
  "platformFeeEnabled" BOOLEAN NOT NULL DEFAULT false,
  "platformFeePaise" INTEGER NOT NULL DEFAULT 0,
  "distanceFeeEnabled" BOOLEAN NOT NULL DEFAULT false,
  "distanceFeeFreeKm" DOUBLE PRECISION NOT NULL DEFAULT 3,
  "distanceFeePerKmPaise" INTEGER NOT NULL DEFAULT 1000,
  "taxEnabled" BOOLEAN NOT NULL DEFAULT true,
  "taxRatePercent" DOUBLE PRECISION NOT NULL DEFAULT 5,
  "estimatedDurationMinutes" INTEGER NOT NULL DEFAULT 15,
  "minDeliveryMinutes" INTEGER NOT NULL DEFAULT 10,
  "maxDeliveryMinutes" INTEGER NOT NULL DEFAULT 25,
  "prepTimeMinutes" INTEGER NOT NULL DEFAULT 5,
  "perKmMinutes" DOUBLE PRECISION NOT NULL DEFAULT 2,
  "expressEnabled" BOOLEAN NOT NULL DEFAULT true,
  "expressLabel" TEXT NOT NULL DEFAULT 'EXPRESS',
  "enforceOperatingHours" BOOLEAN NOT NULL DEFAULT false,
  "openingTime" TEXT NOT NULL DEFAULT '06:00',
  "closingTime" TEXT NOT NULL DEFAULT '23:00',
  "deliverySuspended" BOOLEAN NOT NULL DEFAULT false,
  "suspensionMessage" TEXT,
  "instructionOptions" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "customNoteEnabled" BOOLEAN NOT NULL DEFAULT true,
  "customNotePlaceholder" TEXT NOT NULL DEFAULT 'Add custom delivery note (optional)',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "DeliverySettings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "DeliverySettings_key_key" ON "DeliverySettings"("key");

-- Seed default DeliverySettings idempotently
INSERT INTO "DeliverySettings" ("id", "key", "instructionOptions", "updatedAt")
VALUES (
  'delivery_settings_default',
  'default',
  '[
    {"id":"leave-at-door","label":"Leave at the door","enabled":true,"sortOrder":0,"conflictsWith":["leave-with-security"]},
    {"id":"avoid-bell","label":"Avoid ringing the bell","enabled":true,"sortOrder":1,"conflictsWith":[]},
    {"id":"call-before-delivery","label":"Call before delivery","enabled":true,"sortOrder":2,"conflictsWith":[]},
    {"id":"leave-with-security","label":"Leave with security","enabled":true,"sortOrder":3,"conflictsWith":["leave-at-door"]}
  ]'::jsonb,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("key") DO NOTHING;

-- CreateTable DeliveryZone
CREATE TABLE IF NOT EXISTS "DeliveryZone" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "storeName" TEXT,
  "pincodes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "centerLat" DOUBLE PRECISION,
  "centerLng" DOUBLE PRECISION,
  "radiusKm" DOUBLE PRECISION,
  "deliveryFeePaise" INTEGER,
  "minOrderPaise" INTEGER,
  "prepTimeMinutes" INTEGER,
  "estimatedMinutes" INTEGER,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "DeliveryZone_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "DeliveryZone_isActive_sortOrder_idx" ON "DeliveryZone"("isActive", "sortOrder");

-- CreateTable CheckoutSession
CREATE TABLE IF NOT EXISTS "CheckoutSession" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "addressId" TEXT,
  "deliveryInstructions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "deliveryNote" TEXT,
  "couponCode" TEXT,
  "validatedAt" TIMESTAMP(3),
  "quotedTotalPaise" INTEGER,
  "estimatedDeliveryMinutes" INTEGER,
  "estimatedArrivalAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "CheckoutSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CheckoutSession_userId_key" ON "CheckoutSession"("userId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CheckoutSession_userId_fkey'
  ) THEN
    ALTER TABLE "CheckoutSession"
      ADD CONSTRAINT "CheckoutSession_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
