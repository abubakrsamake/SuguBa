ALTER TABLE "shops"
  ADD COLUMN "publishedAt" TIMESTAMP(3),
  ADD COLUMN "publishedById" TEXT,
  ADD COLUMN "verifiedAt" TIMESTAMP(3),
  ADD COLUMN "verifiedById" TEXT,
  ADD COLUMN "verificationReason" TEXT;

UPDATE "shops"
SET "verifiedAt" = "updatedAt"
WHERE "isVerified" = TRUE;

UPDATE "shops"
SET "publishedAt" = "updatedAt"
WHERE "isPublished" = TRUE AND "isVerified" = TRUE;

-- Keep historical records safe: an unverified shop must never be public.
UPDATE "shops"
SET "isPublished" = FALSE
WHERE "isVerified" = FALSE;
