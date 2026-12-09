CREATE TABLE "merchant_payout_audits" (
  "id" TEXT NOT NULL,
  "payoutId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "details" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "merchant_payout_audits_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "merchant_payout_audits_payoutId_createdAt_idx"
  ON "merchant_payout_audits"("payoutId", "createdAt");
CREATE INDEX "merchant_payout_audits_actorId_createdAt_idx"
  ON "merchant_payout_audits"("actorId", "createdAt");

ALTER TABLE "merchant_payout_audits"
  ADD CONSTRAINT "merchant_payout_audits_payoutId_fkey"
  FOREIGN KEY ("payoutId") REFERENCES "merchant_payouts"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "merchant_payout_audits"
  ADD CONSTRAINT "merchant_payout_audits_actorId_fkey"
  FOREIGN KEY ("actorId") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
