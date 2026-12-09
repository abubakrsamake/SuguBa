INSERT INTO "permissions" ("code")
VALUES ('orders.assign_driver')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("roleCode", "permissionCode")
VALUES
  ('MERCHANT'::"Role", 'orders.assign_driver'),
  ('ADMIN'::"Role", 'orders.assign_driver')
ON CONFLICT ("roleCode", "permissionCode") DO NOTHING;
