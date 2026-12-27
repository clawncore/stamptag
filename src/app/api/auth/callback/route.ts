import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { enforceRateLimit } from "@/lib/rate-limit";
import { SESSION_TTL_MS, sessionCookie } from "@/lib/session";
import { isValidShopDomain, shopifyConfigured } from "@/lib/shopify-config";
import { exchangeAccessToken, verifyShopifyHmac } from "@/lib/shopify-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = await enforceRateLimit(request, "auth-callback", 20);
  if (limited) return limited;
  if (!shopifyConfigured()) {
    return new Response("Shopify credentials are not configured.", { status: 400 });
  }
  const url = new URL(request.url);
  const shop = url.searchParams.get("shop")?.trim().toLowerCase() ?? "";
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  if (!isValidShopDomain(shop) || !code || !state) {
    return new Response("Invalid OAuth callback.", { status: 400 });
  }
  if (!verifyShopifyHmac(url.searchParams)) {
    return new Response("Shopify HMAC check failed.", { status: 401 });
  }

  const db = await prisma();
  const stored = await db.oAuthState.findUnique({ where: { id: state } });
  if (!stored || stored.shop !== shop) {
    return new Response("OAuth state did not match.", { status: 401 });
  }
  await db.oAuthState.delete({ where: { id: state } });

  const token = await exchangeAccessToken(shop, code);
  const sessionId = randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.session.create({
    data: {
      id: sessionId,
      shop,
      state,
      isOnline: false,
      scope: token.scope,
      accessToken: token.accessToken,
      expiresAt,
      expires: expiresAt,
    },
  });
  await db.shop.upsert({
    where: { id: shop },
    create: { id: shop, domain: shop, name: shop.replace(".myshopify.com", ""), accessToken: token.accessToken },
    update: { accessToken: token.accessToken },
  });

  const response = Response.redirect(new URL("/", url.origin));
  response.headers.append("Set-Cookie", sessionCookie(sessionId, request));
  return response;
}
