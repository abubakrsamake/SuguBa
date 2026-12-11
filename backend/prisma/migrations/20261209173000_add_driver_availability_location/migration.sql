ALTER TABLE "users"
  ADD COLUMN "driverAvailable" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "driverLastLatitude" DOUBLE PRECISION,
  ADD COLUMN "driverLastLongitude" DOUBLE PRECISION,
  ADD COLUMN "driverLocationUpdatedAt" TIMESTAMP(3);

CREATE TABLE "driver_audits" (
  "id" TEXT NOT NULL,
  "driverId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "details" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "driver_audits_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "driver_audits"
  ADD CONSTRAINT "driver_audits_driverId_fkey"
  FOREIGN KEY ("driverId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "driver_audits_actorId_fkey"
  FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "driver_audits_driverId_createdAt_idx" ON "driver_audits"("driverId", "createdAt");
CREATE INDEX "driver_audits_actorId_createdAt_idx" ON "driver_audits"("actorId", "createdAt");
