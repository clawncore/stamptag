import type { ReactNode } from "react";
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

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
