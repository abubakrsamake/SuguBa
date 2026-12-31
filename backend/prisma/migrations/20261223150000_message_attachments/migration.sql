CREATE TABLE "message_attachments" (
    "id" TEXT NOT NULL,
    "shopMessageId" TEXT,
    "orderMessageId" TEXT,
    "originalName" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "message_attachments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "message_attachments_exactly_one_message_check"
      CHECK (("shopMessageId" IS NOT NULL AND "orderMessageId" IS NULL)
          OR ("shopMessageId" IS NULL AND "orderMessageId" IS NOT NULL))
);

CREATE UNIQUE INDEX "message_attachments_storageKey_key" ON "message_attachments"("storageKey");
CREATE INDEX "message_attachments_shopMessageId_createdAt_idx"
  ON "message_attachments"("shopMessageId", "createdAt");
CREATE INDEX "message_attachments_orderMessageId_createdAt_idx"
  ON "message_attachments"("orderMessageId", "createdAt");

ALTER TABLE "message_attachments"
  ADD CONSTRAINT "message_attachments_shopMessageId_fkey"
  FOREIGN KEY ("shopMessageId") REFERENCES "shop_messages"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "message_attachments"
  ADD CONSTRAINT "message_attachments_orderMessageId_fkey"
  FOREIGN KEY ("orderMessageId") REFERENCES "order_messages"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
