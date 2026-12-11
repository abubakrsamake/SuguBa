CREATE TABLE "whatsapp_inbound_messages" (
  "id" TEXT NOT NULL,
  "waMessageId" TEXT NOT NULL,
  "fromPhone" TEXT NOT NULL,
  "profileName" TEXT,
  "phoneNumberId" TEXT,
  "messageType" TEXT NOT NULL,
  "textBody" TEXT,
  "providerTimestamp" TIMESTAMP(3),
  "payload" JSONB NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "whatsapp_inbound_messages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "whatsapp_inbound_messages_waMessageId_key"
  ON "whatsapp_inbound_messages"("waMessageId");

CREATE INDEX "whatsapp_inbound_messages_fromPhone_receivedAt_idx"
  ON "whatsapp_inbound_messages"("fromPhone", "receivedAt");

CREATE INDEX "whatsapp_inbound_messages_receivedAt_idx"
  ON "whatsapp_inbound_messages"("receivedAt");
