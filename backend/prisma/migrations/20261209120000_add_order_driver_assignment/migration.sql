ALTER TABLE "orders" ADD COLUMN "driverId" TEXT;

CREATE INDEX "orders_driverId_status_idx" ON "orders"("driverId", "status");

ALTER TABLE "orders"
ADD CONSTRAINT "orders_driverId_fkey"
FOREIGN KEY ("driverId") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
