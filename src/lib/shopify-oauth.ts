import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isValidShopDomain, shopifyAppUrl, shopifyScopes } from "./shopify-config";

export function createOAuthState(): string {
  return randomBytes(16).toString("hex");
}

export function buildAuthorizeUrl(shop: string, state: string): string {
  if (!isValidShopDomain(shop)) throw new Error("Invalid shop domain");
  const key = process.env.SHOPIFY_API_KEY?.trim() ?? "";
  const redirect = `${shopifyAppUrl().replace(/\/$/, "")}/api/auth/callback`;
  const params = new URLSearchParams({
    client_id: key,
    scope: shopifyScopes(),
    redirect_uri: redirect,
    state,
  });
  return `https://${shop}/admin/oauth/authorize?${params.toString()}`;
}

export function verifyShopifyHmac(searchParams: URLSearchParams): boolean {
  const secret = process.env.SHOPIFY_API_SECRET?.trim() ?? "";
  const hmac = searchParams.get("hmac") ?? "";
  if (!secret || !hmac) return false;
  const pairs = [...searchParams.entries()]
    .filter(([key]) => key !== "hmac" && key !== "signature")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  const digest = createHmac("sha256", secret).update(pairs).digest("hex");
  const left = Buffer.from(digest, "utf8");
  const right = Buffer.from(hmac, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function exchangeAccessToken(shop: string, code: string): Promise<{ accessToken: string; scope: string }> {
  const response = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.SHOPIFY_API_KEY?.trim(),
      client_secret: process.env.SHOPIFY_API_SECRET?.trim(),
      code,
    }),
  });
  if (!response.ok) throw new Error("Shopify token exchange failed");
  const payload = (await response.json()) as { access_token?: string; scope?: string };
  if (!payload.access_token) throw new Error("Shopify did not return an access token");
  return { accessToken: payload.access_token, scope: payload.scope ?? "" };
}
