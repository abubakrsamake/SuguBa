CREATE TYPE "ExpenseCategory" AS ENUM ('OPERATIONS', 'TRANSPORT', 'EQUIPMENT', 'MARKETING', 'SALARIES', 'UTILITIES', 'RENT', 'MAINTENANCE', 'OTHER');
CREATE TYPE "ExpenseStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'PAID', 'CANCELLED');
CREATE TYPE "ExpensePaymentMethod" AS ENUM ('CASH', 'BANK_TRANSFER', 'MOBILE_MONEY', 'CARD');
CREATE TYPE "ExpenseApprovalDecision" AS ENUM ('APPROVED', 'REJECTED');
ALTER TYPE "LedgerEntryType" ADD VALUE 'EXPENSE_PAYMENT';
ALTER TYPE "LedgerAccount" ADD VALUE 'OPERATING_EXPENSE';
ALTER TYPE "LedgerAccount" ADD VALUE 'CASH_BANK';

CREATE TABLE "expenses" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "category" "ExpenseCategory" NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'XOF',
  "vendor" TEXT,
  "reference" TEXT,
  "expenseDate" TIMESTAMP(3) NOT NULL,
  "status" "ExpenseStatus" NOT NULL DEFAULT 'DRAFT',
  "createdById" TEXT NOT NULL,
  "submittedAt" TIMESTAMP(3),
  "approvedById" TEXT,
  "approvedAt" TIMESTAMP(3),
  "rejectionReason" TEXT,
  "paidById" TEXT,
  "paidAt" TIMESTAMP(3),
  "paymentMethod" "ExpensePaymentMethod",
  "paymentReference" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "expense_attachments" (
  "id" TEXT NOT NULL,
  "expenseId" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "storageKey" TEXT NOT NULL,
  "originalName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "expense_attachments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "expense_approvals" (
  "id" TEXT NOT NULL,
  "expenseId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "decision" "ExpenseApprovalDecision" NOT NULL,
  "comment" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "expense_approvals_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "expense_audits" (
  "id" TEXT NOT NULL,
  "expenseId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "fromStatus" "ExpenseStatus",
  "toStatus" "ExpenseStatus",
  "note" TEXT,
  "details" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "expense_audits_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "ledger_entries" ADD COLUMN "expenseId" TEXT;
CREATE INDEX "ledger_entries_expenseId_idx" ON "ledger_entries"("expenseId");
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "expenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "expenses_status_expenseDate_idx" ON "expenses"("status", "expenseDate");
CREATE INDEX "expenses_category_expenseDate_idx" ON "expenses"("category", "expenseDate");
CREATE INDEX "expenses_createdById_createdAt_idx" ON "expenses"("createdById", "createdAt");
CREATE UNIQUE INDEX "expense_attachments_storageKey_key" ON "expense_attachments"("storageKey");
CREATE INDEX "expense_attachments_expenseId_createdAt_idx" ON "expense_attachments"("expenseId", "createdAt");
CREATE INDEX "expense_approvals_expenseId_createdAt_idx" ON "expense_approvals"("expenseId", "createdAt");
CREATE INDEX "expense_approvals_actorId_createdAt_idx" ON "expense_approvals"("actorId", "createdAt");
CREATE INDEX "expense_audits_expenseId_createdAt_idx" ON "expense_audits"("expenseId", "createdAt");
CREATE INDEX "expense_audits_actorId_createdAt_idx" ON "expense_audits"("actorId", "createdAt");

ALTER TABLE "expenses" ADD CONSTRAINT "expenses_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_paidById_fkey" FOREIGN KEY ("paidById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "expense_attachments" ADD CONSTRAINT "expense_attachments_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "expenses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "expense_approvals" ADD CONSTRAINT "expense_approvals_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "expenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "expense_approvals" ADD CONSTRAINT "expense_approvals_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "expense_audits" ADD CONSTRAINT "expense_audits_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "expenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "expense_audits" ADD CONSTRAINT "expense_audits_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
