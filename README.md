# StampTag

Barcode and price-tag labels for a Shopify catalog. Production shows the StampTag install listing, then asks the merchant to connect a store. It never serves a shared writable sample catalog.

## What merchants can do

- Choose variants by search, collection, purchase order, inventory transfer, or CSV.
- Select every visible product at once, or match stock counts, instead of checking rows one by one.
- Keep print quantities at 0 until they set them.
- See which products already had labels printed, combine Printed, Stock, Barcode, and This job filters, and use Print again when another set is intentional.
- Generate missing CODE128, EAN-13, or UPC-A barcodes without overwriting existing ones. Barcodes come from the Shopify variant and can be created in StampTag when that field is empty.
- Print calibrated Avery sheets, thermal rolls, or custom sizes, including a start-at-sticker picker.
- Track monthly label usage and upgrade through Shopify Managed Pricing.
- Read the in-app How to Use guide at `/help`, with labeled screenshots for each print step, plus `/privacy` and `/terms`.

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

## Render and Supabase

Use a free Render Web Service and the existing Supabase Postgres database. Do not create a Render Postgres database.

1. In Render, create a Web Service from `https://github.com/clawncore/stamptag`, branch `main`, region Oregon, Free instance.
2. Build command: `npm ci --include=dev && npm run build`
3. Start command: `npm start`
4. Health check path: `/api/health`
5. Set `DATABASE_URL` to the Supabase Session pooler string. If the password contains `!`, write that character as `%21`.
6. Deploy, then open `/api/health` and confirm it returns `{"ok":true}`.
7. Set `SHOPIFY_APP_URL` to the Render HTTPS address, plus `SHOPIFY_API_KEY` and `SHOPIFY_API_SECRET`, then redeploy.
8. The keep-alive workflow pings `https://stamptag.onrender.com/api/health` so the free Render service does not sleep. `APP_URL` is optional and only needed if the Render address changes. Open the repository Actions tab, choose **Keep Render awake**, and click **Run workflow** once. GitHub scheduled runs can start late, so also add a free external cron that requests `https://stamptag.onrender.com/api/health` every 10 minutes.

In Shopify, set the App URL to the Render address and the allowed redirection URL to `https://YOUR-RENDER-HOST/api/auth/callback`. Turn **Embed app in Shopify admin** on, then release that app version. Open StampTag from the store admin after the Render deploy finishes. The embedded app signs the merchant in with a Shopify ID token, so the admin iframe does not need to jump out to the OAuth screen.
