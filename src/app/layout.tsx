import type { ReactNode } from "react";
import "@shopify/polaris/build/esm/styles.css";
import "./globals.css";

export const metadata = {
  title: "StockTag",
  description: "StockTag barcode and price-tag labels for Shopify products, purchase orders, and CSV files.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
