CREATE TABLE "claim_attachments" (
    "id" TEXT NOT NULL,
    "claimId" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "claim_attachments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "claim_attachments_storageKey_key" ON "claim_attachments"("storageKey");
CREATE INDEX "claim_attachments_claimId_createdAt_idx" ON "claim_attachments"("claimId", "createdAt");

ALTER TABLE "claim_attachments"
ADD CONSTRAINT "claim_attachments_claimId_fkey"
FOREIGN KEY ("claimId") REFERENCES "claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "claim_attachments"
ADD CONSTRAINT "claim_attachments_uploadedById_fkey"
FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
