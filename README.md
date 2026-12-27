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

## Render and Supabase

Use a free Render web service and a free Supabase Postgres database. Do not create a Render Postgres database for this setup.

1. In Supabase, create a project and open **Connect**.
2. Copy the **Session pooler** connection string. Render needs that IPv4 address. Replace the password, and keep the string private.
3. In Render, create a Web Service from this GitHub repository. Choose the Free instance.
4. Set the build command to `npm ci && npm run build` and the start command to `npm start`.
5. Add these environment variables:
   - `DATABASE_URL`: the Supabase session pooler string
   - `SHOPIFY_API_KEY`
   - `SHOPIFY_API_SECRET`
   - `SHOPIFY_APP_URL`: the Render HTTPS address, such as `https://stamptag.onrender.com`
6. After the first deploy, open `/api/health` on the Render address and confirm it returns `{"ok":true}`.
7. In this GitHub repository, open **Settings → Secrets and variables → Actions → Variables** and add `APP_URL` with that same Render address. The **Keep Render awake** workflow then requests `/api/health` every 5 minutes.

In Shopify, set the App URL to the Render address and the allowed redirection URL to `https://YOUR-RENDER-HOST/api/auth/callback`. Leave **Embed app in Shopify admin** off until the embedded sign-in work is finished.
