# StampTag

Barcode and price-tag labels for a Shopify catalog. Production shows the StampTag install listing, then asks the merchant to connect a store. It never serves a shared writable sample catalog.

## What merchants can do

- Choose variants by search, collection, purchase order, inventory transfer, or CSV.
- Keep print quantities at 0 until they set them.
- Generate missing CODE128, EAN-13, or UPC-A barcodes without overwriting existing ones.
- Print calibrated Avery sheets, thermal rolls, or custom sizes, including a start-at-sticker picker.
- Track monthly label usage and upgrade through Shopify Managed Pricing.
- Read the in-app How to Use guide at `/help`, plus `/privacy` and `/terms`.

## Plans

- Free: 200 labels/month, purchase orders and transfers, Avery and thermal sizes, start-sticker offset, duplicate-safe barcodes, compare-at prices.
- Pro: unlimited labels, CSV upload, and saved templates.
- Plus: multi-location and team templates, custom dimensions, and logo upload.

## Local demo

```bash
npm install
npm test
npm run dev
```

Open `http://127.0.0.1:3000`. `npm run dev` enables the local sample store. The install listing is at `/listing`. Production shows that listing until a merchant signs in.

## Shopify connection

Set these environment variables, then install the app on a store:

- `SHOPIFY_API_KEY`
- `SHOPIFY_API_SECRET`
- `SHOPIFY_APP_URL`
- `DATABASE_URL`
- `SHOPIFY_APP_HANDLE` (optional, defaults to `stamptag`)
- `SUPPORT_EMAIL` (optional, defaults to `support@stamptag.app`)

A store has to install StampTag and keep a valid session before catalog data loads. Sessions expire after 24 hours, and Sign out ends the session immediately.

`shopify.app.toml` lists the Admin API scopes, including purchase-order read access on API version 2026-10.
