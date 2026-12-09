INSERT INTO "permissions" ("code")
VALUES
  ('wallets.view_balance'),
  ('wallets.view_transactions'),
  ('wallets.request_payout'),
  ('wallets.approve_payout'),
  ('wallets.manage_payout')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("roleCode", "permissionCode")
SELECT 'MERCHANT'::"Role", "code"
FROM "permissions"
WHERE "code" IN ('wallets.view_balance', 'wallets.view_transactions', 'wallets.request_payout')
ON CONFLICT ("roleCode", "permissionCode") DO NOTHING;

INSERT INTO "role_permissions" ("roleCode", "permissionCode")
SELECT 'ADMIN'::"Role", "code"
FROM "permissions"
WHERE "code" IN ('wallets.view_balance', 'wallets.view_transactions', 'wallets.request_payout', 'wallets.approve_payout', 'wallets.manage_payout')
ON CONFLICT ("roleCode", "permissionCode") DO NOTHING;
