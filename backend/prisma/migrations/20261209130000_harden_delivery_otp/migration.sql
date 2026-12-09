ALTER TABLE "orders"
  ADD COLUMN "deliveryOtpRequestedAt" TIMESTAMP(3),
  ADD COLUMN "deliveryOtpAttempts" INTEGER NOT NULL DEFAULT 0;
