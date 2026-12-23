CREATE TABLE "StoreRequest" (
 "id" TEXT PRIMARY KEY, "customerId" TEXT NOT NULL, "orderId" TEXT, "itemId" TEXT, "kind" TEXT NOT NULL,
 "subject" TEXT NOT NULL, "message" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'Received',
 "reply" TEXT NOT NULL DEFAULT '', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "StoreRequest_customerId_updatedAt_idx" ON "StoreRequest"("customerId","updatedAt");
