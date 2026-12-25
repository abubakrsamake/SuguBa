ALTER TABLE "delivery_proofs" ADD COLUMN "idempotencyKey" TEXT;
CREATE UNIQUE INDEX "delivery_proofs_idempotencyKey_key" ON "delivery_proofs"("idempotencyKey");
