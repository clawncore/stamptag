export function shopifyConfigured(): boolean {
  return Boolean(
    process.env.SHOPIFY_API_KEY?.trim() &&
      process.env.SHOPIFY_API_SECRET?.trim() &&
      process.env.SHOPIFY_APP_URL?.trim(),
  );
}

export function shopifyAppUrl(): string {
  return process.env.SHOPIFY_APP_URL?.trim() || "";
}

export function shopifyAppHandle(): string {
  return process.env.SHOPIFY_APP_HANDLE?.trim() || "tagstack";
}

export function shopifyScopes(): string {
  return (
    process.env.SHOPIFY_SCOPES?.trim() ||
    "read_products,write_products,read_inventory,read_locations,read_inventory_transfers,read_inventory_purchase_orders"
  );
}

export function isValidShopDomain(shop: string): boolean {
  return /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop);
}

export const API_VERSION = "2026-10";
