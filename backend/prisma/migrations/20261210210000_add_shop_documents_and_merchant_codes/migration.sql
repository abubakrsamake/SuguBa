ALTER TABLE "shops"
  ADD COLUMN "merchantCode" TEXT,
  ADD COLUMN "merchantCodeProvider" TEXT;

CREATE TYPE "ShopDocumentType" AS ENUM (
  'BUSINESS_REGISTRATION',
  'TAX_CERTIFICATE',
  'OWNER_IDENTITY',
  'PROOF_OF_ADDRESS',
  'OTHER'
);

CREATE TYPE "ShopDocumentStatus" AS ENUM (
  'PENDING',
  'APPROVED',
  'REJECTED'
);

CREATE TABLE "shop_documents" (
  "id" TEXT NOT NULL,
  "shopId" TEXT NOT NULL,
  "type" "ShopDocumentType" NOT NULL,
  "status" "ShopDocumentStatus" NOT NULL DEFAULT 'PENDING',
  "originalName" TEXT NOT NULL,
  "storedName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "uploadedById" TEXT NOT NULL,
  "reviewedAt" TIMESTAMP(3),
  "reviewedById" TEXT,
  "reviewNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "shop_documents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "shop_documents_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "shop_documents_storedName_key" ON "shop_documents"("storedName");
CREATE INDEX "shop_documents_shopId_status_createdAt_idx" ON "shop_documents"("shopId", "status", "createdAt");
