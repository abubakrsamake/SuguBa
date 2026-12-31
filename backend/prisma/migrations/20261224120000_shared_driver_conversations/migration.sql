-- Consolidate per-order driver threads into one private thread per customer/driver pair.
CREATE TABLE "order_conversation_orders" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "order_conversation_orders_pkey" PRIMARY KEY ("id")
);

-- Preserve the order context for every existing message before merging threads.
ALTER TABLE "order_messages" ADD COLUMN "orderId" TEXT;
UPDATE "order_messages" AS message
SET "orderId" = conversation."orderId"
FROM "order_conversations" AS conversation
WHERE message."conversationId" = conversation."id";

-- Keep the oldest conversation as the stable identity for each customer/driver pair.
WITH ranked AS (
    SELECT
        "id",
        FIRST_VALUE("id") OVER (
            PARTITION BY "customerId", "driverId"
            ORDER BY "createdAt" ASC, "id" ASC
        ) AS canonical_id
    FROM "order_conversations"
)
UPDATE "order_messages" AS message
SET "conversationId" = ranked.canonical_id
FROM ranked
WHERE message."conversationId" = ranked."id"
  AND ranked."id" <> ranked.canonical_id;

INSERT INTO "order_conversation_orders" ("id", "conversationId", "orderId", "createdAt")
SELECT
    gen_random_uuid()::text,
    ranked.canonical_id,
    conversation."orderId",
    conversation."createdAt"
FROM "order_conversations" AS conversation
JOIN (
    SELECT
        "id",
        FIRST_VALUE("id") OVER (
            PARTITION BY "customerId", "driverId"
            ORDER BY "createdAt" ASC, "id" ASC
        ) AS canonical_id
    FROM "order_conversations"
) AS ranked ON ranked."id" = conversation."id";

WITH ranked AS (
    SELECT
        "id",
        FIRST_VALUE("id") OVER (
            PARTITION BY "customerId", "driverId"
            ORDER BY "createdAt" ASC, "id" ASC
        ) AS canonical_id
    FROM "order_conversations"
)
UPDATE "order_conversation_orders" AS link
SET "conversationId" = ranked.canonical_id
FROM ranked
WHERE link."conversationId" = ranked."id"
  AND ranked."id" <> ranked.canonical_id;

WITH latest AS (
    SELECT "customerId", "driverId", MAX("updatedAt") AS latest_updated_at
    FROM "order_conversations"
    GROUP BY "customerId", "driverId"
)
UPDATE "order_conversations" AS conversation
SET "updatedAt" = latest.latest_updated_at
FROM latest
WHERE conversation."customerId" = latest."customerId"
  AND conversation."driverId" = latest."driverId"
  AND conversation."id" = (
      SELECT candidate."id"
      FROM "order_conversations" AS candidate
      WHERE candidate."customerId" = latest."customerId"
        AND candidate."driverId" = latest."driverId"
      ORDER BY candidate."createdAt" ASC, candidate."id" ASC
      LIMIT 1
  );

WITH ranked AS (
    SELECT
        "id",
        FIRST_VALUE("id") OVER (
            PARTITION BY "customerId", "driverId"
            ORDER BY "createdAt" ASC, "id" ASC
        ) AS canonical_id
    FROM "order_conversations"
)
DELETE FROM "order_conversations" AS conversation
USING ranked
WHERE conversation."id" = ranked."id"
  AND ranked."id" <> ranked.canonical_id;

ALTER TABLE "order_conversation_orders"
    ADD CONSTRAINT "order_conversation_orders_conversationId_fkey"
    FOREIGN KEY ("conversationId") REFERENCES "order_conversations"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_conversation_orders"
    ADD CONSTRAINT "order_conversation_orders_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "orders"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "order_messages"
    ADD CONSTRAINT "order_messages_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "orders"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "order_conversations" DROP CONSTRAINT IF EXISTS "order_conversations_orderId_fkey";
ALTER TABLE "order_conversations" DROP CONSTRAINT IF EXISTS "order_conversations_orderId_key";
ALTER TABLE "order_conversations" DROP COLUMN "orderId";
CREATE UNIQUE INDEX "order_conversations_customerId_driverId_key"
    ON "order_conversations"("customerId", "driverId");
CREATE UNIQUE INDEX "order_conversation_orders_orderId_key"
    ON "order_conversation_orders"("orderId");
CREATE INDEX "order_conversation_orders_conversationId_createdAt_idx"
    ON "order_conversation_orders"("conversationId", "createdAt");
CREATE INDEX "order_messages_orderId_createdAt_idx"
    ON "order_messages"("orderId", "createdAt");
