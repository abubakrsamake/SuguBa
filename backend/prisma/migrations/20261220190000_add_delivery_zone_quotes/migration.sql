-- Destination-aware checkout and manual transport quote lifecycle.
CREATE TYPE "DeliveryZone" AS ENUM ('BAMAKO', 'MALI_REGION', 'INTERNATIONAL');
CREATE TYPE "DeliveryQuoteStatus" AS ENUM ('NOT_REQUIRED', 'QUOTE_REQUIRED', 'QUOTED', 'ACCEPTED');

ALTER TABLE "order_groups"
  ADD COLUMN "deliveryZone" "DeliveryZone" NOT NULL DEFAULT 'BAMAKO',
  ADD COLUMN "deliveryRegion" TEXT,
  ADD COLUMN "deliveryCountry" TEXT,
  ADD COLUMN "deliveryQuoteStatus" "DeliveryQuoteStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN "transportCompany" TEXT,
  ADD COLUMN "transportQuoteNote" TEXT,
  ADD COLUMN "transportQuoteAmount" DECIMAL(14,2),
  ADD COLUMN "transportQuotedAt" TIMESTAMP(3),
  ADD COLUMN "deliveryQuoteAcceptedAt" TIMESTAMP(3);
