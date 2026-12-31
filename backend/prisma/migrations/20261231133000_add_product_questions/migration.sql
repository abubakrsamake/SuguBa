CREATE TABLE "product_questions" (
  "id" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "authorId" TEXT NOT NULL,
  "answererId" TEXT,
  "question" VARCHAR(1000) NOT NULL,
  "answer" VARCHAR(2000),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "answeredAt" TIMESTAMP(3),
  CONSTRAINT "product_questions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "product_questions_productId_createdAt_idx" ON "product_questions"("productId", "createdAt");
CREATE INDEX "product_questions_authorId_createdAt_idx" ON "product_questions"("authorId", "createdAt");

ALTER TABLE "product_questions" ADD CONSTRAINT "product_questions_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_questions" ADD CONSTRAINT "product_questions_authorId_fkey"
FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_questions" ADD CONSTRAINT "product_questions_answererId_fkey"
FOREIGN KEY ("answererId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
