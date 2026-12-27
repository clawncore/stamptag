"use client";

import { useEffect, useState } from "react";
import { normalizeShopDomain } from "@/lib/shopify-config";
import { SiteFooter } from "./SiteFooter";

export function ConnectStore({ configured, error = "" }: { configured: boolean; error?: string }) {
  const [shop, setShop] = useState("");

  useEffect(() => {
    fetch("/api/auth/logout", { method: "POST" })
      .then((response) => response.arrayBuffer())
      .catch(() => undefined);
  }, []);

  return (
    <main className="connect-shell">
      <section className="connect-card">
        <img src="/stamptag-icon.png" alt="" width={40} height={40} />
        <h1>Connect your Shopify store</h1>
        <p>StampTag prints barcode and price-tag labels for a signed-in Shopify store. Enter the store domain to continue.</p>
        <form
          action="/api/auth"
          method="get"
          onSubmit={(event) => {
            const normalized = normalizeShopDomain(shop);
            if (!normalized) return;
            event.preventDefault();
            window.location.href = `/api/auth?shop=${encodeURIComponent(normalized)}`;
          }}
        >
          <label htmlFor="shop-domain">Store domain</label>
          <input
            id="shop-domain"
            name="shop"
            value={shop}
            onChange={(event) => setShop(event.target.value)}
            placeholder="your-store.myshopify.com"
            autoComplete="off"
            required
          />
          <button type="submit">Connect store</button>
        </form>
        {error ? <p className="connect-error">{error}</p> : null}
        {!error && !configured ? <p>Shopify connection is not configured on this server yet.</p> : null}
        <SiteFooter />
      </section>
    </main>
  );
}
