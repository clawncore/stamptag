import { shopifyConfigured } from "./shopify-config";

export function demoModeAllowed(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if (process.env.SHOPIFY_API_KEY?.trim() || process.env.SHOPIFY_API_SECRET?.trim()) return false;
  if (shopifyConfigured()) return false;
  return process.env.ALLOW_DEMO_MODE === "true";
}

export function demoWritesAllowed(): boolean {
  return demoModeAllowed() && process.env.ALLOW_DEMO_WRITES === "true";
}
