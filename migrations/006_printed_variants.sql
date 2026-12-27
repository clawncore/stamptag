CREATE TABLE IF NOT EXISTS "PrintedVariant" (
  "shopId" TEXT NOT NULL REFERENCES "Shop"("id") ON DELETE CASCADE,
  "variantId" TEXT NOT NULL,
  "labelsPrinted" INTEGER NOT NULL DEFAULT 0,
  "lastPrintedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("shopId", "variantId")
);
