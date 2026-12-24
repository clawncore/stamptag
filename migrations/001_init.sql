CREATE TABLE IF NOT EXISTS "Shop" (
  "id" TEXT PRIMARY KEY,
  "domain" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "plan" TEXT NOT NULL DEFAULT 'free',
  "accessToken" TEXT,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "Session" (
  "id" TEXT PRIMARY KEY,
  "shop" TEXT NOT NULL,
  "state" TEXT NOT NULL,
  "isOnline" BOOLEAN NOT NULL DEFAULT FALSE,
  "scope" TEXT,
  "accessToken" TEXT NOT NULL,
  "expires" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "Session_shop_idx" ON "Session" ("shop");

CREATE TABLE IF NOT EXISTS "LabelTemplate" (
  "id" TEXT PRIMARY KEY,
  "shopId" TEXT NOT NULL REFERENCES "Shop"("id") ON DELETE CASCADE,
  "name" TEXT NOT NULL,
  "isDefault" BOOLEAN NOT NULL DEFAULT FALSE,
  "config" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "LabelTemplate_shopId_idx" ON "LabelTemplate" ("shopId");

CREATE TABLE IF NOT EXISTS "UsageMonth" (
  "id" TEXT PRIMARY KEY,
  "shopId" TEXT NOT NULL REFERENCES "Shop"("id") ON DELETE CASCADE,
  "yearMonth" TEXT NOT NULL,
  "labelsPrinted" INTEGER NOT NULL DEFAULT 0,
  UNIQUE ("shopId", "yearMonth")
);

CREATE TABLE IF NOT EXISTS "BarcodeOverride" (
  "shopId" TEXT NOT NULL REFERENCES "Shop"("id") ON DELETE CASCADE,
  "variantId" TEXT NOT NULL,
  "barcode" TEXT NOT NULL,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("shopId", "variantId")
);

CREATE TABLE IF NOT EXISTS "OAuthState" (
  "id" TEXT PRIMARY KEY,
  "shop" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
