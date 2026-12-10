CREATE TABLE "platform_notification_settings" (
  "id" TEXT NOT NULL DEFAULT 'default',
  "emailEnabled" BOOLEAN NOT NULL DEFAULT false,
  "smsEnabled" BOOLEAN NOT NULL DEFAULT false,
  "whatsappEnabled" BOOLEAN NOT NULL DEFAULT false,
  "pushEnabled" BOOLEAN NOT NULL DEFAULT true,
  "updatedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "platform_notification_settings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "platform_notification_settings_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "platform_notification_settings" ("id","updatedAt") VALUES ('default', CURRENT_TIMESTAMP);
