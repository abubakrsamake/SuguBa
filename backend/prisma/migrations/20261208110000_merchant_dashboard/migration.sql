ALTER TABLE "shops" ADD COLUMN "lowStockThreshold" INTEGER NOT NULL DEFAULT 5;
CREATE INDEX "orders_createdAt_idx" ON "orders"("createdAt");
CREATE INDEX "orders_shopId_createdAt_idx" ON "orders"("shopId", "createdAt");
