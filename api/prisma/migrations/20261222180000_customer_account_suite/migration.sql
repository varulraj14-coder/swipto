-- Safe additive migration: Customer Account Suite (Profile Preferences, Deletion Requests,
-- FAQs, Support Tickets, Returns & Refunds, Business Settings, Notification Campaigns, Admin Audit Logs)

-- 1. Extend AppNotification
ALTER TABLE "AppNotification"
  ADD COLUMN IF NOT EXISTS "campaignId" TEXT,
  ADD COLUMN IF NOT EXISTS "category" TEXT NOT NULL DEFAULT 'Orders',
  ADD COLUMN IF NOT EXISTS "image" TEXT,
  ADD COLUMN IF NOT EXISTS "ctaLabel" TEXT,
  ADD COLUMN IF NOT EXISTS "destinationUrl" TEXT;

CREATE INDEX IF NOT EXISTS "AppNotification_userId_category_idx" ON "AppNotification"("userId", "category");
CREATE INDEX IF NOT EXISTS "AppNotification_campaignId_idx" ON "AppNotification"("campaignId");

-- 2. CustomerPreferences
CREATE TABLE IF NOT EXISTS "CustomerPreferences" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "orderUpdates" BOOLEAN NOT NULL DEFAULT true,
  "smsEnabled" BOOLEAN NOT NULL DEFAULT true,
  "whatsappEnabled" BOOLEAN NOT NULL DEFAULT true,
  "promoOffers" BOOLEAN NOT NULL DEFAULT true,
  "priceDrops" BOOLEAN NOT NULL DEFAULT true,
  "wishlistOffers" BOOLEAN NOT NULL DEFAULT true,
  "emailEnabled" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomerPreferences_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CustomerPreferences_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "CustomerPreferences_userId_key" ON "CustomerPreferences"("userId");

-- 3. AccountDeletionRequest
CREATE TABLE IF NOT EXISTS "AccountDeletionRequest" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "reason" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "adminNote" TEXT,
  "processedById" TEXT,
  "processedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AccountDeletionRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AccountDeletionRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "AccountDeletionRequest_userId_status_idx" ON "AccountDeletionRequest"("userId", "status");
CREATE INDEX IF NOT EXISTS "AccountDeletionRequest_status_createdAt_idx" ON "AccountDeletionRequest"("status", "createdAt");

-- 4. FaqItem
CREATE TABLE IF NOT EXISTS "FaqItem" (
  "id" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "question" TEXT NOT NULL,
  "answer" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FaqItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "FaqItem_category_isActive_sortOrder_idx" ON "FaqItem"("category", "isActive", "sortOrder");

-- 5. SupportTicket & SupportTicketMessage
CREATE TABLE IF NOT EXISTS "SupportTicket" (
  "id" TEXT NOT NULL,
  "ticketNumber" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "orderId" TEXT,
  "orderNumber" TEXT,
  "itemId" TEXT,
  "category" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "priority" TEXT NOT NULL DEFAULT 'NORMAL',
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "assignedToId" TEXT,
  "linkedReturnId" TEXT,
  "attachments" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupportTicket_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "SupportTicket_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SupportTicket_ticketNumber_key" ON "SupportTicket"("ticketNumber");
CREATE INDEX IF NOT EXISTS "SupportTicket_customerId_createdAt_idx" ON "SupportTicket"("customerId", "createdAt");
CREATE INDEX IF NOT EXISTS "SupportTicket_status_priority_idx" ON "SupportTicket"("status", "priority");
CREATE INDEX IF NOT EXISTS "SupportTicket_orderId_idx" ON "SupportTicket"("orderId");

CREATE TABLE IF NOT EXISTS "SupportTicketMessage" (
  "id" TEXT NOT NULL,
  "ticketId" TEXT NOT NULL,
  "senderId" TEXT NOT NULL,
  "senderRole" TEXT NOT NULL,
  "senderName" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "isInternal" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupportTicketMessage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupportTicketMessage_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "SupportTicketMessage_ticketId_createdAt_idx" ON "SupportTicketMessage"("ticketId", "createdAt");

-- 6. ReturnRequest & ReturnRequestItem
CREATE TABLE IF NOT EXISTS "ReturnRequest" (
  "id" TEXT NOT NULL,
  "requestNumber" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "orderNumber" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "resolution" TEXT NOT NULL DEFAULT 'REFUND',
  "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
  "comments" TEXT,
  "evidenceUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "refundAmountPaise" INTEGER NOT NULL DEFAULT 0,
  "refundDestination" TEXT,
  "refundReference" TEXT,
  "rejectionReason" TEXT,
  "adminNote" TEXT,
  "replacementOrderId" TEXT,
  "restockReviewed" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ReturnRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ReturnRequest_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ReturnRequest_requestNumber_key" ON "ReturnRequest"("requestNumber");
CREATE INDEX IF NOT EXISTS "ReturnRequest_customerId_createdAt_idx" ON "ReturnRequest"("customerId", "createdAt");
CREATE INDEX IF NOT EXISTS "ReturnRequest_orderId_idx" ON "ReturnRequest"("orderId");
CREATE INDEX IF NOT EXISTS "ReturnRequest_status_createdAt_idx" ON "ReturnRequest"("status", "createdAt");

CREATE TABLE IF NOT EXISTS "ReturnRequestItem" (
  "id" TEXT NOT NULL,
  "returnRequestId" TEXT NOT NULL,
  "orderItemId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "variantId" TEXT,
  "productName" TEXT NOT NULL,
  "variantLabel" TEXT,
  "quantity" INTEGER NOT NULL,
  "unitPricePaise" INTEGER NOT NULL,
  "refundPaise" INTEGER NOT NULL,
  CONSTRAINT "ReturnRequestItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ReturnRequestItem_returnRequestId_fkey" FOREIGN KEY ("returnRequestId") REFERENCES "ReturnRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "ReturnRequestItem_returnRequestId_idx" ON "ReturnRequestItem"("returnRequestId");
CREATE INDEX IF NOT EXISTS "ReturnRequestItem_orderItemId_idx" ON "ReturnRequestItem"("orderItemId");

-- 7. BusinessSettings
CREATE TABLE IF NOT EXISTS "BusinessSettings" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL DEFAULT 'default',
  "returnWindowHours" INTEGER NOT NULL DEFAULT 24,
  "allowReplacement" BOOLEAN NOT NULL DEFAULT true,
  "evidenceRequiredReasons" TEXT[] NOT NULL DEFAULT ARRAY['Damaged product', 'Expired product', 'Wrong product delivered']::TEXT[],
  "returnReasons" TEXT[] NOT NULL DEFAULT ARRAY['Damaged product', 'Missing item', 'Wrong product delivered', 'Expired product', 'Poor quality']::TEXT[],
  "codRefundMethod" TEXT NOT NULL DEFAULT 'Store support will arrange UPI / Bank transfer after verification',
  "refundProcessingText" TEXT NOT NULL DEFAULT 'Refund settlement timelines depend on your payment method and bank.',
  "supportEmail" TEXT,
  "supportPhone" TEXT,
  "supportWhatsapp" TEXT,
  "supportHours" TEXT NOT NULL DEFAULT '6:00 AM – 11:00 PM IST',
  "supportResponseTime" TEXT NOT NULL DEFAULT 'Usually replies within 15–30 minutes',
  "supportCategories" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "invoiceBusinessName" TEXT NOT NULL DEFAULT 'Swipto',
  "invoiceLogoUrl" TEXT,
  "invoiceRegisteredAddress" TEXT,
  "invoiceGstin" TEXT,
  "invoicePrefix" TEXT NOT NULL DEFAULT 'INV',
  "invoiceFooter" TEXT NOT NULL DEFAULT 'Thank you for shopping with Swipto. This is a computer-generated invoice.',
  "invoiceCustomerCare" TEXT,
  "invoiceShowTaxBreakdown" BOOLEAN NOT NULL DEFAULT true,
  "notificationTemplates" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BusinessSettings_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "BusinessSettings_key_key" ON "BusinessSettings"("key");

-- 8. NotificationCampaign
CREATE TABLE IF NOT EXISTS "NotificationCampaign" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "image" TEXT,
  "category" TEXT NOT NULL DEFAULT 'Offers',
  "destinationType" TEXT NOT NULL DEFAULT 'offers',
  "destinationUrl" TEXT,
  "ctaLabel" TEXT,
  "audienceType" TEXT NOT NULL DEFAULT 'ALL',
  "audienceZoneId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "scheduledAt" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3),
  "sentAt" TIMESTAMP(3),
  "sentCount" INTEGER NOT NULL DEFAULT 0,
  "readCount" INTEGER NOT NULL DEFAULT 0,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NotificationCampaign_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "NotificationCampaign_status_scheduledAt_idx" ON "NotificationCampaign"("status", "scheduledAt");

-- 9. AdminAuditLog
CREATE TABLE IF NOT EXISTS "AdminAuditLog" (
  "id" TEXT NOT NULL,
  "adminId" TEXT NOT NULL,
  "adminName" TEXT,
  "action" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "note" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdminAuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "AdminAuditLog_entityType_entityId_createdAt_idx" ON "AdminAuditLog"("entityType", "entityId", "createdAt");
CREATE INDEX IF NOT EXISTS "AdminAuditLog_createdAt_idx" ON "AdminAuditLog"("createdAt");

-- Seed default BusinessSettings singleton (idempotent)
INSERT INTO "BusinessSettings" ("id", "key", "supportCategories", "notificationTemplates")
VALUES (
  'business_settings_default',
  'default',
  '[
    {"id":"order_issues","label":"Order Issues","icon":"package_2","description":"Missing items, wrong pack size, or order edits"},
    {"id":"delivery_delay","label":"Delivery Delay","icon":"two_wheeler","description":"ETA updates or delivery partner coordination"},
    {"id":"payment_issues","label":"Payment Issues","icon":"payments","description":"Failed transactions, double charges, or receipts"},
    {"id":"damaged_item","label":"Damaged Item","icon":"broken_image","description":"Broken, leaked, or spoiled groceries"},
    {"id":"returns_refunds","label":"Returns & Refunds","icon":"assignment_return","description":"Refund status, replacements, and eligibility"},
    {"id":"coupons","label":"Coupons","icon":"local_offer","description":"Promo code terms and discount eligibility"}
  ]'::jsonb,
  '[
    {"key":"return_submitted","title":"Return Request Submitted","message":"Your return request {{requestNumber}} for order #{{orderNumber}} has been received and is under review."},
    {"key":"return_approved","title":"Return Approved","message":"Your return request {{requestNumber}} has been approved by our team."},
    {"key":"refund_initiated","title":"Refund Initiated","message":"Refund for {{requestNumber}} (Order #{{orderNumber}}) has been initiated."},
    {"key":"ticket_replied","title":"Support Ticket Updated","message":"Our support team replied to ticket {{ticketNumber}}."}
  ]'::jsonb
)
ON CONFLICT ("key") DO NOTHING;

-- Seed starter editable FAQs (idempotent)
INSERT INTO "FaqItem" ("id", "category", "question", "answer", "sortOrder", "isActive")
VALUES
  ('faq_refund_time', 'Returns & Refunds', 'How are refunds processed?', 'Refunds are initiated after our team reviews your return request. Settlement time depends on your payment method and bank. You can track each stage inside Returns & Refunds.', 1, true),
  ('faq_missing_damaged', 'Damaged Item', 'What if an item is missing or damaged?', 'Open Returns & Refunds or raise a Support Ticket within the return window configured for your order. Attaching clear photos helps our team verify damaged or expired items faster.', 2, true),
  ('faq_address_change', 'Delivery Delay', 'Can I change my delivery address after placing an order?', 'Because quick-commerce orders begin packing quickly, address changes are only possible before packing starts. Contact support immediately if you need help with an active order.', 3, true),
  ('faq_payment_issue', 'Payment Issues', 'My payment was deducted but the order was not confirmed.', 'Failed or interrupted payments are usually reconciled automatically by your payment provider. If the status does not update, raise a ticket under Payment Issues with your order number or safe transaction reference.', 4, true),
  ('faq_coupon_apply', 'Coupons', 'Why is my coupon code not applying?', 'Coupons require the cart subtotal to meet the minimum order value and must be within their active validity period. Check the Offers page for current terms.', 5, true),
  ('faq_order_cancel', 'Order Issues', 'How do I cancel an order?', 'You can cancel eligible orders from the Live Order Tracking page before dispatch. Availability depends on the current order stage and store policy.', 6, true)
ON CONFLICT ("id") DO NOTHING;
