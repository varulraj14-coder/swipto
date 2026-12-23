-- AlterEnum OrderStatus (backward-compatible additive value)
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'PACKING' AFTER 'PAYMENT_VERIFIED';

-- AlterTable DeliveryPartnerProfile
ALTER TABLE "DeliveryPartnerProfile"
  ADD COLUMN IF NOT EXISTS "lastLocationAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "ratingAvg" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "ratingCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable Order
ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "remainingDistanceKm" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "deliveryOtpExpiresAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deliveryOtpVerifiedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "arrivedAtStoreAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "pickedUpAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "outForDeliveryAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "arrivedAtCustomerAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cancellationReason" TEXT,
  ADD COLUMN IF NOT EXISTS "cancellationNote" TEXT,
  ADD COLUMN IF NOT EXISTS "cancelledByRole" TEXT,
  ADD COLUMN IF NOT EXISTS "refundStatus" TEXT,
  ADD COLUMN IF NOT EXISTS "refundReference" TEXT;

-- AlterTable OrderStatusHistory
ALTER TABLE "OrderStatusHistory"
  ADD COLUMN IF NOT EXISTS "previousStatus" TEXT,
  ADD COLUMN IF NOT EXISTS "reason" TEXT,
  ADD COLUMN IF NOT EXISTS "updatedById" TEXT,
  ADD COLUMN IF NOT EXISTS "updatedByRole" TEXT;

-- AlterTable DeliverySettings (Tracking Settings)
ALTER TABLE "DeliverySettings"
  ADD COLUMN IF NOT EXISTS "liveTrackingEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "locationUpdateIntervalSec" INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS "staleGpsThresholdSec" INTEGER NOT NULL DEFAULT 60,
  ADD COLUMN IF NOT EXISTS "deliveryDelayThresholdMin" INTEGER NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS "packingDurationMinutes" INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS "deliveryOtpEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "deliveryOtpExpiryMinutes" INTEGER NOT NULL DEFAULT 120,
  ADD COLUMN IF NOT EXISTS "allowCancelConfirmed" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "allowCancelPacking" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "allowCancelPacked" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "allowCustomerRatings" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "supportPhone" TEXT,
  ADD COLUMN IF NOT EXISTS "supportEmail" TEXT,
  ADD COLUMN IF NOT EXISTS "supportWhatsapp" TEXT,
  ADD COLUMN IF NOT EXISTS "mapTileUrl" TEXT;

-- CreateTable OrderRating
CREATE TABLE IF NOT EXISTS "OrderRating" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "partnerId" TEXT,
  "stars" INTEGER NOT NULL,
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "comment" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "OrderRating_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "OrderRating_orderId_key" ON "OrderRating"("orderId");
CREATE INDEX IF NOT EXISTS "OrderRating_partnerId_createdAt_idx" ON "OrderRating"("partnerId", "createdAt");
CREATE INDEX IF NOT EXISTS "OrderRating_customerId_idx" ON "OrderRating"("customerId");

-- CreateTable OrderChatMessage
CREATE TABLE IF NOT EXISTS "OrderChatMessage" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "senderId" TEXT NOT NULL,
  "senderRole" TEXT NOT NULL,
  "senderName" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "isRead" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "OrderChatMessage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "OrderChatMessage_orderId_createdAt_idx" ON "OrderChatMessage"("orderId", "createdAt");

-- CreateTable AppNotification
CREATE TABLE IF NOT EXISTS "AppNotification" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "orderId" TEXT,
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "type" TEXT NOT NULL DEFAULT 'ORDER',
  "isRead" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AppNotification_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "AppNotification_userId_createdAt_idx" ON "AppNotification"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "AppNotification_userId_isRead_idx" ON "AppNotification"("userId", "isRead");

-- Foreign keys (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'OrderRating_orderId_fkey') THEN
    ALTER TABLE "OrderRating" ADD CONSTRAINT "OrderRating_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'OrderRating_customerId_fkey') THEN
    ALTER TABLE "OrderRating" ADD CONSTRAINT "OrderRating_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'OrderRating_partnerId_fkey') THEN
    ALTER TABLE "OrderRating" ADD CONSTRAINT "OrderRating_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'OrderChatMessage_orderId_fkey') THEN
    ALTER TABLE "OrderChatMessage" ADD CONSTRAINT "OrderChatMessage_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'OrderChatMessage_senderId_fkey') THEN
    ALTER TABLE "OrderChatMessage" ADD CONSTRAINT "OrderChatMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AppNotification_userId_fkey') THEN
    ALTER TABLE "AppNotification" ADD CONSTRAINT "AppNotification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
