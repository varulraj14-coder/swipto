-- Safe additive migration: Unified Customer Authentication System
-- Preserves all existing users, IDs, password hashes, roles, and relationships.
-- Does NOT mark existing contacts as verified without evidence.

-- 1. Make email, phone, passwordHash optional on User & add auth metadata columns
ALTER TABLE "User"
  ALTER COLUMN "email" DROP NOT NULL,
  ALTER COLUMN "phone" DROP NOT NULL,
  ALTER COLUMN "passwordHash" DROP NOT NULL;

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "emailVerifiedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "phoneVerifiedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastLoginAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "passwordChangedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "marketingConsentAt" TIMESTAMP(3);

-- 2. Extend RefreshToken for active sessions & Remember Me
ALTER TABLE "RefreshToken"
  ADD COLUMN IF NOT EXISTS "rememberMe" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "userAgent" TEXT,
  ADD COLUMN IF NOT EXISTS "ipAddress" TEXT,
  ADD COLUMN IF NOT EXISTS "lastUsedAt" TIMESTAMP(3);

-- 3. OtpChallenge (hashed OTP storage, purpose isolation, rate-limit metadata)
CREATE TABLE IF NOT EXISTS "OtpChallenge" (
  "id" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "contactType" TEXT NOT NULL,
  "contact" TEXT NOT NULL,
  "codeHash" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "maxAttempts" INTEGER NOT NULL DEFAULT 5,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "resendAvailableAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "invalidatedAt" TIMESTAMP(3),
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OtpChallenge_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "OtpChallenge_contact_purpose_createdAt_idx" ON "OtpChallenge"("contact", "purpose", "createdAt");
CREATE INDEX IF NOT EXISTS "OtpChallenge_expiresAt_idx" ON "OtpChallenge"("expiresAt");

-- 4. AuthActionToken (short-lived single-use authorization for signup completion & password reset)
CREATE TABLE IF NOT EXISTS "AuthActionToken" (
  "id" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "contactType" TEXT NOT NULL,
  "contact" TEXT NOT NULL,
  "userId" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuthActionToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "AuthActionToken_tokenHash_key" ON "AuthActionToken"("tokenHash");
CREATE INDEX IF NOT EXISTS "AuthActionToken_purpose_contact_idx" ON "AuthActionToken"("purpose", "contact");
CREATE INDEX IF NOT EXISTS "AuthActionToken_expiresAt_idx" ON "AuthActionToken"("expiresAt");

-- 5. AuthSettings (singleton)
CREATE TABLE IF NOT EXISTS "AuthSettings" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL DEFAULT 'default',
  "enableMobileOtp" BOOLEAN NOT NULL DEFAULT true,
  "enableEmailOtp" BOOLEAN NOT NULL DEFAULT true,
  "enableMobilePassword" BOOLEAN NOT NULL DEFAULT true,
  "enableEmailPassword" BOOLEAN NOT NULL DEFAULT true,
  "enableRegistration" BOOLEAN NOT NULL DEFAULT true,
  "allowOptionalPassword" BOOLEAN NOT NULL DEFAULT true,
  "enableGuestBrowsing" BOOLEAN NOT NULL DEFAULT true,
  "requireVerifiedMobileCheckout" BOOLEAN NOT NULL DEFAULT false,
  "otpExpirySeconds" INTEGER NOT NULL DEFAULT 300,
  "otpResendCooldownSeconds" INTEGER NOT NULL DEFAULT 30,
  "otpMaxAttempts" INTEGER NOT NULL DEFAULT 5,
  "otpRateLimitPerWindow" INTEGER NOT NULL DEFAULT 5,
  "smsProvider" TEXT NOT NULL DEFAULT 'mock',
  "smsSenderId" TEXT,
  "smsLoginTemplateId" TEXT,
  "smsSignupTemplateId" TEXT,
  "smsResetTemplateId" TEXT,
  "emailProvider" TEXT NOT NULL DEFAULT 'mock',
  "emailFromName" TEXT NOT NULL DEFAULT 'Swipto',
  "emailFromAddress" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuthSettings_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "AuthSettings_key_key" ON "AuthSettings"("key");

INSERT INTO "AuthSettings" ("id", "key")
VALUES ('auth_settings_default', 'default')
ON CONFLICT ("key") DO NOTHING;

-- 6. AuthSecurityEvent (never stores passwords or plaintext OTPs)
CREATE TABLE IF NOT EXISTS "AuthSecurityEvent" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "eventType" TEXT NOT NULL,
  "contactType" TEXT,
  "maskedTarget" TEXT,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "success" BOOLEAN NOT NULL DEFAULT true,
  "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuthSecurityEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "AuthSecurityEvent_userId_createdAt_idx" ON "AuthSecurityEvent"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "AuthSecurityEvent_eventType_createdAt_idx" ON "AuthSecurityEvent"("eventType", "createdAt");
