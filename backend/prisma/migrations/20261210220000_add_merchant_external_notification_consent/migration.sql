ALTER TABLE "shops"
ADD COLUMN "externalNotificationsConsent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "externalNotificationsConsentAt" TIMESTAMP(3);
