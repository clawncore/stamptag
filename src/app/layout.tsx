import type { ReactNode } from "react";
import { headers } from "next/headers";
import "@shopify/polaris/build/esm/styles.css";
import "./globals.css";

export const metadata = {
  title: "StampTag",
  description: "Install StampTag to print barcode and price-tag labels for Shopify products, purchase orders, and CSV files.",
  icons: {
    icon: [
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/stamptag-icon.png", sizes: "1200x1200", type: "image/png" },
    ],
    apple: "/stamptag-icon-192.png",
  },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const apiKey = process.env.SHOPIFY_API_KEY?.trim() ?? "";
  const embedded = (await headers()).get("x-stamptag-embedded") === "1";
  return (
    <html lang="en">
      <head>
        {apiKey && embedded ? <meta name="shopify-api-key" content={apiKey} /> : null}
        {apiKey && embedded ? <script src="https://cdn.shopify.com/shopifycloud/app-bridge.js" /> : null}
      </head>
      <body>{children}</body>
    </html>
  );
}
