CREATE TABLE "admin_sessions" ("id" TEXT NOT NULL,"userId" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"expiresAt" TIMESTAMP(3) NOT NULL,"revokedAt" TIMESTAMP(3),"userAgent" TEXT,"ipAddress" TEXT,CONSTRAINT "admin_sessions_pkey" PRIMARY KEY ("id"),CONSTRAINT "admin_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE INDEX "admin_sessions_userId_createdAt_idx" ON "admin_sessions"("userId","createdAt");
CREATE INDEX "admin_sessions_expiresAt_revokedAt_idx" ON "admin_sessions"("expiresAt","revokedAt");
