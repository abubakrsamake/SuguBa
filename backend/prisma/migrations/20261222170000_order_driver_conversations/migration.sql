CREATE TABLE "order_conversations" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "driverId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "order_conversations_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "order_messages" (
  "id" TEXT NOT NULL,
  "conversationId" TEXT NOT NULL,
  "senderId" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "order_messages_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "order_conversations_orderId_key" ON "order_conversations"("orderId");
CREATE INDEX "order_conversations_customerId_updatedAt_idx" ON "order_conversations"("customerId","updatedAt");
CREATE INDEX "order_conversations_driverId_updatedAt_idx" ON "order_conversations"("driverId","updatedAt");
CREATE INDEX "order_messages_conversationId_createdAt_idx" ON "order_messages"("conversationId","createdAt");
ALTER TABLE "order_conversations" ADD CONSTRAINT "order_conversations_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_conversations" ADD CONSTRAINT "order_conversations_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_conversations" ADD CONSTRAINT "order_conversations_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_messages" ADD CONSTRAINT "order_messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "order_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_messages" ADD CONSTRAINT "order_messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
