CREATE TYPE "ReconciliationLineStatus" AS ENUM ('MATCHED', 'AMOUNT_MISMATCH', 'MISSING_INTERNAL', 'DUPLICATE', 'NOT_SETTLED');

CREATE TABLE "payment_reconciliation_batches" (
  "id" TEXT NOT NULL,
  "provider" "PaymentProvider" NOT NULL,
  "fileName" TEXT NOT NULL,
  "fileHash" TEXT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'XOF',
  "periodStart" TIMESTAMP(3) NOT NULL,
  "periodEnd" TIMESTAMP(3) NOT NULL,
  "totalRows" INTEGER NOT NULL,
  "matchedRows" INTEGER NOT NULL DEFAULT 0,
  "exceptionRows" INTEGER NOT NULL DEFAULT 0,
  "totalAmount" DECIMAL(16,2) NOT NULL DEFAULT 0,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_reconciliation_batches_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "payment_reconciliation_lines" (
  "id" TEXT NOT NULL,
  "batchId" TEXT NOT NULL,
  "rowNumber" INTEGER NOT NULL,
  "externalTransactionId" TEXT,
  "providerReference" TEXT,
  "transactionDate" TIMESTAMP(3) NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'XOF',
  "providerStatus" TEXT NOT NULL,
  "phone" TEXT,
  "status" "ReconciliationLineStatus" NOT NULL,
  "difference" DECIMAL(14,2),
  "paymentTransactionId" TEXT,
  "rawData" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_reconciliation_lines_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "payment_reconciliation_batches_provider_fileHash_key" ON "payment_reconciliation_batches"("provider","fileHash");
CREATE INDEX "payment_reconciliation_batches_provider_createdAt_idx" ON "payment_reconciliation_batches"("provider","createdAt");
CREATE INDEX "payment_reconciliation_batches_periodStart_periodEnd_idx" ON "payment_reconciliation_batches"("periodStart","periodEnd");
CREATE UNIQUE INDEX "payment_reconciliation_lines_batchId_rowNumber_key" ON "payment_reconciliation_lines"("batchId","rowNumber");
CREATE INDEX "payment_reconciliation_lines_batchId_status_idx" ON "payment_reconciliation_lines"("batchId","status");
CREATE INDEX "payment_reconciliation_lines_externalTransactionId_idx" ON "payment_reconciliation_lines"("externalTransactionId");
CREATE INDEX "payment_reconciliation_lines_providerReference_idx" ON "payment_reconciliation_lines"("providerReference");
ALTER TABLE "payment_reconciliation_batches" ADD CONSTRAINT "payment_reconciliation_batches_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_reconciliation_lines" ADD CONSTRAINT "payment_reconciliation_lines_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "payment_reconciliation_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "payment_reconciliation_lines" ADD CONSTRAINT "payment_reconciliation_lines_paymentTransactionId_fkey" FOREIGN KEY ("paymentTransactionId") REFERENCES "payment_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
