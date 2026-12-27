ALTER TABLE "Session" ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMPTZ;

UPDATE "Session"
SET "expiresAt" = COALESCE("expires", "createdAt" + INTERVAL '24 hours')
WHERE "expiresAt" IS NULL;

CREATE TABLE IF NOT EXISTS "RateLimit" (
  "id" TEXT PRIMARY KEY,
  "count" INTEGER NOT NULL,
  "resetAt" TIMESTAMPTZ NOT NULL
);
