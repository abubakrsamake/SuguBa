CREATE TYPE "DeliveryAuthorizationStatus" AS ENUM ('ACTIVE', 'REVOKED', 'CONSUMED');

CREATE TABLE "delivery_authorizations" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "DeliveryAuthorizationStatus" NOT NULL DEFAULT 'ACTIVE',
    "depositAddress" VARCHAR(500) NOT NULL,
    "depositInstructions" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "recipientName" VARCHAR(160),
    "recipientPhone" VARCHAR(32),
    "authorizedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_authorizations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "delivery_authorizations_orderId_version_key"
    ON "delivery_authorizations"("orderId", "version");

CREATE INDEX "delivery_authorizations_orderId_status_idx"
    ON "delivery_authorizations"("orderId", "status");

CREATE INDEX "delivery_authorizations_customerId_createdAt_idx"
    ON "delivery_authorizations"("customerId", "createdAt");

-- Defense in depth: PostgreSQL itself guarantees at most one active authorization per order.
CREATE UNIQUE INDEX "delivery_authorizations_one_active_per_order"
    ON "delivery_authorizations"("orderId")
    WHERE "status" = 'ACTIVE';

ALTER TABLE "delivery_authorizations"
    ADD CONSTRAINT "delivery_authorizations_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "orders"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "delivery_authorizations"
    ADD CONSTRAINT "delivery_authorizations_customerId_fkey"
    FOREIGN KEY ("customerId") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
