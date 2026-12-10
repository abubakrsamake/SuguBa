CREATE TYPE "FinancePeriodStatus" AS ENUM ('OPEN', 'READY', 'APPROVED', 'LOCKED');

CREATE TABLE "finance_periods" (
  "id" TEXT NOT NULL,
  "periodKey" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "status" "FinancePeriodStatus" NOT NULL DEFAULT 'OPEN',
  "debitTotal" DECIMAL(16,2) NOT NULL DEFAULT 0,
  "creditTotal" DECIMAL(16,2) NOT NULL DEFAULT 0,
  "snapshot" JSONB,
  "createdById" TEXT NOT NULL,
  "approvedById" TEXT,
  "lockedById" TEXT,
  "approvedAt" TIMESTAMP(3),
  "lockedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "finance_periods_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "finance_period_audits" (
  "id" TEXT NOT NULL,
  "periodId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "details" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "finance_period_audits_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "finance_periods_periodKey_key" ON "finance_periods"("periodKey");
CREATE INDEX "finance_periods_startsAt_endsAt_idx" ON "finance_periods"("startsAt", "endsAt");
CREATE INDEX "finance_periods_status_startsAt_idx" ON "finance_periods"("status", "startsAt");
CREATE INDEX "finance_period_audits_periodId_createdAt_idx" ON "finance_period_audits"("periodId", "createdAt");
CREATE INDEX "finance_period_audits_actorId_createdAt_idx" ON "finance_period_audits"("actorId", "createdAt");
ALTER TABLE "finance_periods" ADD CONSTRAINT "finance_periods_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "finance_periods" ADD CONSTRAINT "finance_periods_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "finance_periods" ADD CONSTRAINT "finance_periods_lockedById_fkey" FOREIGN KEY ("lockedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "finance_period_audits" ADD CONSTRAINT "finance_period_audits_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "finance_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "finance_period_audits" ADD CONSTRAINT "finance_period_audits_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Verrouille la ligne de période pendant chaque écriture pour sérialiser les clôtures concurrentes.
CREATE OR REPLACE FUNCTION prevent_locked_finance_ledger_mutation() RETURNS trigger AS $
DECLARE entry_date TIMESTAMP(3);
BEGIN
  IF TG_OP = 'UPDATE' THEN
    PERFORM id FROM "finance_periods"
      WHERE "status" = 'LOCKED' AND OLD."createdAt" >= "startsAt" AND OLD."createdAt" < "endsAt"
      FOR SHARE;
    IF FOUND THEN
      RAISE EXCEPTION 'FINANCE_PERIOD_LOCKED: ledger entries in a locked period are immutable';
    END IF;
  END IF;
  entry_date := CASE WHEN TG_OP = 'DELETE' THEN OLD."createdAt" ELSE NEW."createdAt" END;
  PERFORM id FROM "finance_periods"
    WHERE "status" = 'LOCKED' AND entry_date >= "startsAt" AND entry_date < "endsAt"
    FOR SHARE;
  IF FOUND THEN
    RAISE EXCEPTION 'FINANCE_PERIOD_LOCKED: ledger entries in a locked period are immutable';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$ LANGUAGE plpgsql;
CREATE TRIGGER "ledger_entries_locked_period_guard"
BEFORE INSERT OR UPDATE OR DELETE ON "ledger_entries"
FOR EACH ROW EXECUTE FUNCTION prevent_locked_finance_ledger_mutation();
