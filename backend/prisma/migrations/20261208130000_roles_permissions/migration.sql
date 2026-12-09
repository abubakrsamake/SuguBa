BEGIN;

CREATE TABLE "roles" (
  "code" "Role" NOT NULL,
  CONSTRAINT "roles_pkey" PRIMARY KEY ("code")
);

CREATE TABLE "permissions" (
  "code" TEXT NOT NULL,
  CONSTRAINT "permissions_pkey" PRIMARY KEY ("code")
);

CREATE TABLE "role_permissions" (
  "roleCode" "Role" NOT NULL,
  "permissionCode" TEXT NOT NULL,
  CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("roleCode", "permissionCode"),
  CONSTRAINT "role_permissions_roleCode_fkey" FOREIGN KEY ("roleCode") REFERENCES "roles"("code") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "role_permissions_permissionCode_fkey" FOREIGN KEY ("permissionCode") REFERENCES "permissions"("code") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "user_permissions" (
  "userId" TEXT NOT NULL,
  "permissionCode" TEXT NOT NULL,
  "allowed" BOOLEAN NOT NULL,
  CONSTRAINT "user_permissions_pkey" PRIMARY KEY ("userId", "permissionCode"),
  CONSTRAINT "user_permissions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "user_permissions_permissionCode_fkey" FOREIGN KEY ("permissionCode") REFERENCES "permissions"("code") ON DELETE CASCADE ON UPDATE CASCADE
);

INSERT INTO "roles" ("code") VALUES ('ADMIN'), ('MERCHANT'), ('CLIENT'), ('DRIVER');

INSERT INTO "permissions" ("code") VALUES
  ('shops.view_shop'), ('shops.add_shop'), ('shops.change_shop'), ('shops.verify_shop'),
  ('products.view_product'), ('products.add_product'), ('products.change_product'), ('products.delete_product'),
  ('subscriptions.view_subscription'), ('subscriptions.manage_subscription'),
  ('orders.view_order'), ('orders.add_order'), ('orders.change_order_status'), ('orders.cancel_order'),
  ('users.view_user'), ('users.manage_user_status'),
  ('messages.view_message'), ('messages.reply_message');

INSERT INTO "role_permissions" ("roleCode", "permissionCode")
SELECT 'ADMIN'::"Role", "code" FROM "permissions";

INSERT INTO "role_permissions" ("roleCode", "permissionCode") VALUES
  ('MERCHANT', 'shops.view_shop'), ('MERCHANT', 'shops.add_shop'), ('MERCHANT', 'shops.change_shop'),
  ('MERCHANT', 'products.view_product'), ('MERCHANT', 'products.add_product'),
  ('MERCHANT', 'products.change_product'), ('MERCHANT', 'products.delete_product'),
  ('MERCHANT', 'subscriptions.view_subscription'), ('MERCHANT', 'subscriptions.manage_subscription'),
  ('MERCHANT', 'orders.view_order'), ('MERCHANT', 'orders.add_order'),
  ('MERCHANT', 'orders.change_order_status'), ('MERCHANT', 'orders.cancel_order'),
  ('MERCHANT', 'users.view_user'), ('MERCHANT', 'messages.view_message'), ('MERCHANT', 'messages.reply_message'),
  ('CLIENT', 'shops.view_shop'), ('CLIENT', 'products.view_product'),
  ('CLIENT', 'orders.view_order'), ('CLIENT', 'orders.add_order'), ('CLIENT', 'orders.cancel_order'),
  ('CLIENT', 'messages.view_message'), ('CLIENT', 'messages.reply_message'),
  ('DRIVER', 'orders.view_order'), ('DRIVER', 'orders.change_order_status');

ALTER TABLE "users" ADD COLUMN "isSuperAdmin" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD CONSTRAINT "users_superadmin_active_admin_check" CHECK (NOT "isSuperAdmin" OR ("role" = 'ADMIN' AND "status" = 'ACTIVE'));
ALTER TABLE "users" ADD CONSTRAINT "users_role_fkey" FOREIGN KEY ("role") REFERENCES "roles"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

DO $$
BEGIN
  UPDATE "users" SET "isSuperAdmin" = true WHERE "username" = 'admin' AND "role" = 'ADMIN' AND "status" = 'ACTIVE';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Le compte administrateur actif admin est requis pour initialiser le superadmin';
  END IF;
END $$;

COMMIT;
