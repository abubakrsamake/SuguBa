CREATE TYPE "ClaimStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'REJECTED', 'CLOSED');
CREATE TYPE "ClaimPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');
CREATE TYPE "ClaimCategory" AS ENUM ('ORDER', 'PAYMENT', 'DELIVERY', 'PRODUCT', 'OTHER');

CREATE TABLE "claims" (
  "id" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "orderId" TEXT,
  "assignedToId" TEXT,
  "category" "ClaimCategory" NOT NULL,
  "priority" "ClaimPriority" NOT NULL DEFAULT 'NORMAL',
  "status" "ClaimStatus" NOT NULL DEFAULT 'OPEN',
  "subject" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "resolution" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "closedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "claims_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "claim_messages" (
  "id" TEXT NOT NULL,
  "claimId" TEXT NOT NULL,
  "senderId" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "isInternal" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "claim_messages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "claim_audits" (
  "id" TEXT NOT NULL,
  "claimId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "fromStatus" "ClaimStatus",
  "toStatus" "ClaimStatus",
  "note" TEXT,
  "details" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "claim_audits_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "claims" ADD CONSTRAINT "claims_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "claims" ADD CONSTRAINT "claims_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "claims" ADD CONSTRAINT "claims_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "claim_messages" ADD CONSTRAINT "claim_messages_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "claim_messages" ADD CONSTRAINT "claim_messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "claim_audits" ADD CONSTRAINT "claim_audits_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "claim_audits" ADD CONSTRAINT "claim_audits_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "claims_customerId_createdAt_idx" ON "claims"("customerId", "createdAt");
CREATE INDEX "claims_status_priority_createdAt_idx" ON "claims"("status", "priority", "createdAt");
CREATE INDEX "claims_assignedToId_status_idx" ON "claims"("assignedToId", "status");
CREATE INDEX "claims_orderId_idx" ON "claims"("orderId");
CREATE INDEX "claim_messages_claimId_createdAt_idx" ON "claim_messages"("claimId", "createdAt");
CREATE INDEX "claim_audits_claimId_createdAt_idx" ON "claim_audits"("claimId", "createdAt");
CREATE INDEX "claim_audits_actorId_createdAt_idx" ON "claim_audits"("actorId", "createdAt");

INSERT INTO "permissions" ("code") VALUES ('claims.view_claim'), ('claims.manage_claim') ON CONFLICT ("code") DO NOTHING;
INSERT INTO "role_permissions" ("roleCode", "permissionCode") VALUES ('ADMIN', 'claims.view_claim'), ('ADMIN', 'claims.manage_claim') ON CONFLICT ("roleCode", "permissionCode") DO NOTHING;
