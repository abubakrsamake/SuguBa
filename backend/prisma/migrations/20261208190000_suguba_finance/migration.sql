-- SuguBa marketplace finance migration (additive / non-destructive)
-- Apply on a verified backup. Existing subscriptions and COD orders are preserved.

ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'PARTIALLY_REFUNDED';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'REFUNDED';

CREATE TYPE "PaymentProvider" AS ENUM ('ORANGE_MONEY', 'WAVE', 'MOOV_MONEY');
CREATE TYPE "PaymentTransactionStatus" AS ENUM ('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED');
CREATE TYPE "CommissionStatus" AS ENUM ('HELD', 'EARNED', 'CANCELLED', 'ADJUSTED');
CREATE TYPE "PaymentRefundStatus" AS ENUM ('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED');
CREATE TYPE "LedgerEntryType" AS ENUM ('PAYMENT_SETTLEMENT', 'ESCROW_RELEASE', 'REFUND', 'REFUND_ADJUSTMENT', 'MERCHANT_PAYOUT', 'PAYOUT_REVERSAL');
CREATE TYPE "LedgerAccount" AS ENUM ('MOBILE_MONEY_CLEARING', 'MERCHANT_PENDING', 'MERCHANT_AVAILABLE', 'PLATFORM_PENDING', 'PLATFORM_EARNED', 'PAYMENT_FEES', 'CUSTOMER_REFUND', 'PAYOUT_CLEARING');
CREATE TYPE "LedgerDirection" AS ENUM ('DEBIT', 'CREDIT');
CREATE TYPE "DeliveryConfirmationMethod" AS ENUM ('CUSTOMER_OTP', 'AUTOMATIC_TIMEOUT', 'ADMIN');
CREATE TYPE "WebhookEventStatus" AS ENUM ('RECEIVED', 'PROCESSED', 'FAILED');
CREATE TYPE "MerchantPayoutMode" AS ENUM ('MANUAL', 'AUTOMATIC');
CREATE TYPE "MerchantPayoutStatus" AS ENUM ('REQUESTED', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED');

ALTER TABLE "orders" ALTER COLUMN "totalAmount" TYPE DECIMAL(14,2);

ALTER TABLE "orders"
  ADD COLUMN "subtotalProducts" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "discountAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "deliveryFee" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "paidAt" TIMESTAMP(3),
  ADD COLUMN "deliveredAt" TIMESTAMP(3),
  ADD COLUMN "refundedAt" TIMESTAMP(3),
  ADD COLUMN "deliveryOtpHash" TEXT,
  ADD COLUMN "deliveryOtpExpiresAt" TIMESTAMP(3),
  ADD COLUMN "deliveryOtpVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "deliveryConfirmationMethod" "DeliveryConfirmationMethod";

-- Existing rows remain untouched; financial backfill must not assume they were paid.
CREATE TABLE "merchant_wallets" (
  "id" TEXT NOT NULL,
  "shopId" TEXT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'XOF',
  "pendingBalance" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "availableBalance" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "debtBalance" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "merchant_wallets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "merchant_wallets_shopId_key" UNIQUE ("shopId"),
  CONSTRAINT "merchant_wallets_nonnegative_check" CHECK ("pendingBalance" >= 0 AND "availableBalance" >= 0 AND "debtBalance" >= 0),
  CONSTRAINT "merchant_wallets_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "payment_transactions" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "provider" "PaymentProvider" NOT NULL,
  "status" "PaymentTransactionStatus" NOT NULL DEFAULT 'PENDING',
  "amount" DECIMAL(14,2) NOT NULL,
  "mobileMoneyFee" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "currency" TEXT NOT NULL DEFAULT 'XOF',
  "phone" TEXT,
  "checkoutUrl" TEXT,
  "providerReference" TEXT,
  "externalTransactionId" TEXT,
  "idempotencyKey" TEXT NOT NULL,
  "paidAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payment_transactions_idempotencyKey_key" UNIQUE ("idempotencyKey"),
  CONSTRAINT "payment_transactions_provider_externalTransactionId_key" UNIQUE ("provider", "externalTransactionId"),
  CONSTRAINT "payment_transactions_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "payment_transactions_amount_check" CHECK ("amount" > 0 AND "mobileMoneyFee" >= 0)
);

CREATE INDEX "payment_transactions_orderId_status_idx" ON "payment_transactions"("orderId", "status");
CREATE INDEX "payment_transactions_provider_createdAt_idx" ON "payment_transactions"("provider", "createdAt");
-- Prisma schema cannot express partial unique indexes; these prevent parallel active
-- attempts and double settlement for a single order.
CREATE UNIQUE INDEX "payment_transactions_one_active_per_order"
  ON "payment_transactions"("orderId")
  WHERE "status" IN ('PENDING', 'PROCESSING');
CREATE UNIQUE INDEX "payment_transactions_one_paid_per_order"
  ON "payment_transactions"("orderId")
  WHERE "status" = 'PAID';

CREATE TABLE "order_commissions" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "shopId" TEXT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'XOF',
  "commissionRateBps" INTEGER NOT NULL DEFAULT 1500,
  "subtotalProducts" DECIMAL(14,2) NOT NULL,
  "discountAmount" DECIMAL(14,2) NOT NULL,
  "commissionBase" DECIMAL(14,2) NOT NULL,
  "deliveryFee" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "grossPlatformCommission" DECIMAL(14,2) NOT NULL,
  "grossMerchantProducts" DECIMAL(14,2) NOT NULL,
  "mobileMoneyFee" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "platformFeeShare" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "merchantFeeShare" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "netPlatformAmount" DECIMAL(14,2) NOT NULL,
  "netMerchantAmount" DECIMAL(14,2) NOT NULL,
  "refundedProductAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "refundedDeliveryAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "status" "CommissionStatus" NOT NULL DEFAULT 'HELD',
  "heldAt" TIMESTAMP(3),
  "earnedAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "order_commissions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "order_commissions_orderId_key" UNIQUE ("orderId"),
  CONSTRAINT "order_commissions_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "order_commissions_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "order_commissions_rate_check" CHECK ("commissionRateBps" BETWEEN 0 AND 10000)
);
CREATE INDEX "order_commissions_shopId_status_idx" ON "order_commissions"("shopId", "status");
CREATE INDEX "order_commissions_createdAt_idx" ON "order_commissions"("createdAt");

CREATE TABLE "payment_refunds" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "paymentTransactionId" TEXT NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "productAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "deliveryAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "currency" TEXT NOT NULL DEFAULT 'XOF',
  "status" "PaymentRefundStatus" NOT NULL DEFAULT 'PENDING',
  "externalRefundId" TEXT,
  "idempotencyKey" TEXT NOT NULL,
  "reason" TEXT,
  "processedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "payment_refunds_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payment_refunds_idempotencyKey_key" UNIQUE ("idempotencyKey"),
  CONSTRAINT "payment_refunds_paymentTransactionId_externalRefundId_key" UNIQUE ("paymentTransactionId", "externalRefundId"),
  CONSTRAINT "payment_refunds_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "payment_refunds_paymentTransactionId_fkey" FOREIGN KEY ("paymentTransactionId") REFERENCES "payment_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "payment_refunds_amount_check" CHECK ("amount" > 0 AND "productAmount" >= 0 AND "deliveryAmount" >= 0 AND "amount" = "productAmount" + "deliveryAmount")
);
CREATE INDEX "payment_refunds_orderId_status_idx" ON "payment_refunds"("orderId", "status");

CREATE TABLE "payment_webhook_events" (
  "id" TEXT NOT NULL,
  "provider" "PaymentProvider" NOT NULL,
  "deduplicationKey" TEXT NOT NULL,
  "paymentTransactionId" TEXT,
  "status" "WebhookEventStatus" NOT NULL DEFAULT 'RECEIVED',
  "payloadHash" TEXT NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processedAt" TIMESTAMP(3),
  CONSTRAINT "payment_webhook_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payment_webhook_events_provider_deduplicationKey_key" UNIQUE ("provider", "deduplicationKey"),
  CONSTRAINT "payment_webhook_events_paymentTransactionId_fkey" FOREIGN KEY ("paymentTransactionId") REFERENCES "payment_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "payment_webhook_events_status_receivedAt_idx" ON "payment_webhook_events"("status", "receivedAt");

CREATE TABLE "merchant_payouts" (
  "id" TEXT NOT NULL,
  "walletId" TEXT NOT NULL,
  "shopId" TEXT NOT NULL,
  "mode" "MerchantPayoutMode" NOT NULL,
  "provider" "PaymentProvider",
  "amount" DECIMAL(14,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'XOF',
  "destinationPhone" TEXT NOT NULL,
  "status" "MerchantPayoutStatus" NOT NULL DEFAULT 'REQUESTED',
  "idempotencyKey" TEXT NOT NULL,
  "providerReference" TEXT,
  "externalPayoutId" TEXT,
  "requestedById" TEXT,
  "processedAt" TIMESTAMP(3),
  "failureReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "merchant_payouts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "merchant_payouts_idempotencyKey_key" UNIQUE ("idempotencyKey"),
  CONSTRAINT "merchant_payouts_provider_externalPayoutId_key" UNIQUE ("provider", "externalPayoutId"),
  CONSTRAINT "merchant_payouts_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "merchant_wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "merchant_payouts_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "merchant_payouts_amount_check" CHECK ("amount" > 0)
);
CREATE INDEX "merchant_payouts_shopId_status_createdAt_idx" ON "merchant_payouts"("shopId", "status", "createdAt");

CREATE TABLE "ledger_entries" (
  "id" TEXT NOT NULL,
  "journalId" TEXT NOT NULL,
  "walletId" TEXT,
  "shopId" TEXT,
  "orderId" TEXT,
  "paymentTransactionId" TEXT,
  "paymentRefundId" TEXT,
  "merchantPayoutId" TEXT,
  "type" "LedgerEntryType" NOT NULL,
  "account" "LedgerAccount" NOT NULL,
  "direction" "LedgerDirection" NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'XOF',
  "idempotencyKey" TEXT NOT NULL,
  "referenceEntryId" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ledger_entries_idempotencyKey_key" UNIQUE ("idempotencyKey"),
  CONSTRAINT "ledger_entries_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "merchant_wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ledger_entries_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ledger_entries_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ledger_entries_paymentTransactionId_fkey" FOREIGN KEY ("paymentTransactionId") REFERENCES "payment_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ledger_entries_paymentRefundId_fkey" FOREIGN KEY ("paymentRefundId") REFERENCES "payment_refunds"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ledger_entries_merchantPayoutId_fkey" FOREIGN KEY ("merchantPayoutId") REFERENCES "merchant_payouts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ledger_entries_amount_check" CHECK ("amount" > 0)
);
CREATE INDEX "ledger_entries_journalId_idx" ON "ledger_entries"("journalId");
CREATE INDEX "ledger_entries_walletId_createdAt_idx" ON "ledger_entries"("walletId", "createdAt");
CREATE INDEX "ledger_entries_shopId_createdAt_idx" ON "ledger_entries"("shopId", "createdAt");
CREATE INDEX "ledger_entries_orderId_idx" ON "ledger_entries"("orderId");
CREATE INDEX "ledger_entries_account_createdAt_idx" ON "ledger_entries"("account", "createdAt");

-- A ledger is append-only. Corrections must be posted as compensating entries.
CREATE FUNCTION reject_ledger_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'ledger_entries is append-only; insert a compensating entry';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "ledger_entries_no_update"
BEFORE UPDATE OR DELETE ON "ledger_entries"
FOR EACH ROW EXECUTE FUNCTION reject_ledger_mutation();


-- Every journal must balance at transaction commit.
CREATE FUNCTION enforce_ledger_journal_balanced() RETURNS trigger AS $$
DECLARE debit_total NUMERIC(14,2);
DECLARE credit_total NUMERIC(14,2);
BEGIN
  SELECT
    COALESCE(SUM(CASE WHEN "direction" = 'DEBIT' THEN "amount" ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN "direction" = 'CREDIT' THEN "amount" ELSE 0 END), 0)
  INTO debit_total, credit_total
  FROM "ledger_entries"
  WHERE "journalId" = NEW."journalId";

  IF debit_total <> credit_total THEN
    RAISE EXCEPTION 'Unbalanced ledger journal %: debit %, credit %',
      NEW."journalId", debit_total, credit_total;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "ledger_entries_journal_balanced"
AFTER INSERT ON "ledger_entries"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION enforce_ledger_journal_balanced();

CREATE FUNCTION reject_ledger_truncate() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'ledger_entries cannot be truncated';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "ledger_entries_no_truncate"
BEFORE TRUNCATE ON "ledger_entries"
FOR EACH STATEMENT EXECUTE FUNCTION reject_ledger_truncate();
