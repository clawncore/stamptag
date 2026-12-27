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

export type ShopifyAccessToken = {
  accessToken: string;
  scope: string;
  expiresAt: Date | null;
  refreshToken: string | null;
};

function readTokenPayload(payload: {
  access_token?: string;
  scope?: string;
  expires_in?: number;
  refresh_token?: string;
}): ShopifyAccessToken {
  if (!payload.access_token) throw new Error("Shopify did not return an access token");
  const expiresAt =
    typeof payload.expires_in === "number" && payload.expires_in > 0
      ? new Date(Date.now() + payload.expires_in * 1000)
      : null;
  return {
    accessToken: payload.access_token,
    scope: payload.scope ?? "",
    expiresAt,
    refreshToken: payload.refresh_token?.trim() || null,
  };
}

export async function exchangeAccessToken(shop: string, code: string): Promise<ShopifyAccessToken> {
  const response = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.SHOPIFY_API_KEY?.trim(),
      client_secret: process.env.SHOPIFY_API_SECRET?.trim(),
      code,
      expiring: 1,
    }),
  });
  if (!response.ok) throw new Error("Shopify token exchange failed");
  return readTokenPayload((await response.json()) as Parameters<typeof readTokenPayload>[0]);
}

export async function exchangeIdToken(shop: string, idToken: string): Promise<ShopifyAccessToken> {
  const response = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.SHOPIFY_API_KEY?.trim(),
      client_secret: process.env.SHOPIFY_API_SECRET?.trim(),
      grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
      subject_token: idToken,
      subject_token_type: "urn:ietf:params:oauth:token-type:id_token",
      requested_token_type: "urn:shopify:params:oauth:token-type:offline-access-token",
      expiring: 1,
    }),
  });
  if (!response.ok) throw new Error("Shopify ID token exchange failed");
  return readTokenPayload((await response.json()) as Parameters<typeof readTokenPayload>[0]);
}

export async function refreshAccessToken(shop: string, refreshToken: string): Promise<ShopifyAccessToken> {
  const response = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.SHOPIFY_API_KEY?.trim() ?? "",
      client_secret: process.env.SHOPIFY_API_SECRET?.trim() ?? "",
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  });
  if (!response.ok) throw new Error("Shopify token refresh failed");
  return readTokenPayload((await response.json()) as Parameters<typeof readTokenPayload>[0]);
}
