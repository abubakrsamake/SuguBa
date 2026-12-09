CREATE TABLE "payment_instruction_settings" (
  "id" TEXT NOT NULL DEFAULT 'default',
  "orangePhone" TEXT NOT NULL,
  "moovPhone" TEXT NOT NULL,
  "orangeHolderName" TEXT NOT NULL DEFAULT '',
  "moovHolderName" TEXT NOT NULL DEFAULT '',
  "orangeEnabled" BOOLEAN NOT NULL DEFAULT true,
  "moovEnabled" BOOLEAN NOT NULL DEFAULT true,
  "instructions" TEXT NOT NULL DEFAULT 'Effectuez le transfert, puis conservez la référence de transaction.',
  "updatedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "payment_instruction_settings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "payment_instruction_audits" (
  "id" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "previousData" JSONB NOT NULL,
  "nextData" JSONB NOT NULL,
  "reason" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_instruction_audits_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "payment_instruction_settings"
  ADD CONSTRAINT "payment_instruction_settings_updatedById_fkey"
  FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "payment_instruction_audits"
  ADD CONSTRAINT "payment_instruction_audits_actorId_fkey"
  FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "payment_instruction_audits_createdAt_idx" ON "payment_instruction_audits"("createdAt");
CREATE INDEX "payment_instruction_audits_actorId_createdAt_idx" ON "payment_instruction_audits"("actorId", "createdAt");

INSERT INTO "payment_instruction_settings"
  ("id", "orangePhone", "moovPhone", "updatedAt")
VALUES
  ('default', '84507563', '62025994', CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "permissions" ("code") VALUES ('payments.manage_instructions')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("roleCode", "permissionCode")
VALUES ('ADMIN', 'payments.manage_instructions')
ON CONFLICT ("roleCode", "permissionCode") DO NOTHING;
