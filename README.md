# Barcode Label Printer

Print barcode and price-tag labels for a Shopify catalog. The app opens on a sample store when Shopify credentials are not set, and it can generate a real PDF immediately.

## What merchants can do

- Choose variants by search, collection, purchase order, inventory transfer, or CSV.
- Keep print quantities at 0 until they set them.
- Generate missing CODE128, EAN-13, or UPC-A barcodes without overwriting existing ones.
- Print calibrated Avery sheets, thermal rolls, or custom sizes, including a start-at-sticker picker.
- Save label templates and watch monthly label usage.

## Local demo

```bash
npm install
npm test
npm run dev
```

Open `http://127.0.0.1:3000`. The demo store is Northline Supply.

## Shopify connection

Set these environment variables, then use Connect Shopify:

- `SHOPIFY_API_KEY`
- `SHOPIFY_API_SECRET`
- `SHOPIFY_APP_URL`
- `DATABASE_URL`

`shopify.app.toml` lists the Admin API scopes, including purchase-order read access on API version 2026-10.

Local development stores templates and usage in SQLite. A Postgres `DATABASE_URL` uses the Postgres Prisma schema.
