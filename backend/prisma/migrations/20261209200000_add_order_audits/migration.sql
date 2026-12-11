CREATE TABLE "order_audits" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "fromStatus" "OrderStatus",
  "toStatus" "OrderStatus",
  "previousDriverId" TEXT,
  "newDriverId" TEXT,
  "reason" TEXT,
  "details" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "order_audits_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "order_audits_orderId_createdAt_idx" ON "order_audits"("orderId", "createdAt");
CREATE INDEX "order_audits_actorId_createdAt_idx" ON "order_audits"("actorId", "createdAt");

ALTER TABLE "order_audits" ADD CONSTRAINT "order_audits_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_audits" ADD CONSTRAINT "order_audits_actorId_fkey"
  FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
