INSERT INTO "users" ("id", "username", "name", "role", "status", "isMock", "createdAt", "updatedAt")
SELECT md5(random()::text || clock_timestamp()::text)::uuid::text,
       'admin', 'Admin Suguba', 'ADMIN', 'ACTIVE', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "users");
