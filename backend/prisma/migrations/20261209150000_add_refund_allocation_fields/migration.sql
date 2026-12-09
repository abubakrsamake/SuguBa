-- Store the exact allocation reserved before contacting a Mobile Money provider.
ALTER TABLE "payment_refunds"
  ADD COLUMN "platformProductAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "merchantProductAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "merchantDeliveryAmount" DECIMAL(14,2) NOT NULL DEFAULT 0;

ALTER TABLE "payment_refunds"
  ADD CONSTRAINT "payment_refunds_allocation_check"
  CHECK (
    "platformProductAmount" >= 0 AND
    "merchantProductAmount" >= 0 AND
    "merchantDeliveryAmount" >= 0 AND
    "platformProductAmount" + "merchantProductAmount" + "merchantDeliveryAmount" <= "amount"
  );
