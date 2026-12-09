ALTER TABLE "users" ALTER COLUMN "phone" DROP NOT NULL;
ALTER TABLE "users" ADD COLUMN "googleSubject" TEXT;
CREATE UNIQUE INDEX "users_googleSubject_key" ON "users"("googleSubject");

CREATE TABLE "favorites" (
    "userId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "favorites_pkey" PRIMARY KEY ("userId", "productId"),
    CONSTRAINT "favorites_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "favorites_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "favorites_userId_createdAt_idx" ON "favorites"("userId", "createdAt");

CREATE TABLE "shop_conversations" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "shop_conversations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "shop_conversations_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "shop_conversations_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "shop_conversations_customerId_shopId_key" ON "shop_conversations"("customerId", "shopId");
CREATE INDEX "shop_conversations_shopId_lastMessageAt_idx" ON "shop_conversations"("shopId", "lastMessageAt");
CREATE INDEX "shop_conversations_customerId_lastMessageAt_idx" ON "shop_conversations"("customerId", "lastMessageAt");

CREATE TABLE "shop_messages" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "shop_messages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "shop_messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "shop_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "shop_messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "shop_messages_conversationId_createdAt_idx" ON "shop_messages"("conversationId", "createdAt");
