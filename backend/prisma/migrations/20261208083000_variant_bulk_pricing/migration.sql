CREATE TYPE "BulkPricingMode" AS ENUM ('FLAT', 'PROGRESSIVE');

ALTER TABLE "product_variants"
ADD COLUMN "pricingMode" "BulkPricingMode" NOT NULL DEFAULT 'FLAT',
ADD COLUMN "priceTiers" JSONB NOT NULL DEFAULT '[]';
