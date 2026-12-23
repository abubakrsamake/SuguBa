-- Additive delivery confirmation and evidence model.
-- Legacy OTP columns and enum values are intentionally retained during the
-- transition so existing deployments and historical records remain readable.

CREATE TYPE "DeliveryConfirmationStatus" AS ENUM (
  'PENDING',
  'AWAITING_CUSTOMER',
  'DISPUTED',
  'APPROVED',
  'REJECTED',
  'CLOSED'
);

CREATE TYPE "DeliveryConfirmationMode" AS ENUM (
  'CUSTOMER_PRESENT',
  'UNATTENDED_DEPOSIT'
);

CREATE TYPE "DeliveryProofType" AS ENUM (
  'DEPOSIT_PHOTO',
  'COURIER_ATTESTATION'
);

CREATE TABLE "delivery_confirmations" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "status" "DeliveryConfirmationStatus" NOT NULL DEFAULT 'PENDING',
  "method" "DeliveryConfirmationMode",
  "submittedAt" TIMESTAMP(3),
  "customerConfirmedAt" TIMESTAMP(3),
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewNote" TEXT,
  "closedById" TEXT,
  "closedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "delivery_confirmations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "delivery_proofs" (
  "id" TEXT NOT NULL,
  "confirmationId" TEXT NOT NULL,
  "uploadedById" TEXT NOT NULL,
  "type" "DeliveryProofType" NOT NULL,
  "storageKey" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileSize" INTEGER NOT NULL,
  "latitude" DOUBLE PRECISION,
  "longitude" DOUBLE PRECISION,
  "capturedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "delivery_proofs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "delivery_confirmations_orderId_key"
  ON "delivery_confirmations"("orderId");
CREATE INDEX "delivery_confirmations_status_submittedAt_idx"
  ON "delivery_confirmations"("status", "submittedAt");
CREATE INDEX "delivery_confirmations_reviewedById_reviewedAt_idx"
  ON "delivery_confirmations"("reviewedById", "reviewedAt");
CREATE UNIQUE INDEX "delivery_proofs_storageKey_key"
  ON "delivery_proofs"("storageKey");
CREATE INDEX "delivery_proofs_confirmationId_createdAt_idx"
  ON "delivery_proofs"("confirmationId", "createdAt");
CREATE INDEX "delivery_proofs_uploadedById_createdAt_idx"
  ON "delivery_proofs"("uploadedById", "createdAt");

ALTER TABLE "delivery_confirmations"
  ADD CONSTRAINT "delivery_confirmations_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "orders"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "delivery_confirmations"
  ADD CONSTRAINT "delivery_confirmations_reviewedById_fkey"
  FOREIGN KEY ("reviewedById") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "delivery_confirmations"
  ADD CONSTRAINT "delivery_confirmations_closedById_fkey"
  FOREIGN KEY ("closedById") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "delivery_proofs"
  ADD CONSTRAINT "delivery_proofs_confirmationId_fkey"
  FOREIGN KEY ("confirmationId") REFERENCES "delivery_confirmations"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "delivery_proofs"
  ADD CONSTRAINT "delivery_proofs_uploadedById_fkey"
  FOREIGN KEY ("uploadedById") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
