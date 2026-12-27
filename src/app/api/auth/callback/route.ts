import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  SESSION_TTL_MS,
  clearOauthStateCookie,
  readOauthStateCookie,
  sessionCookie,
} from "@/lib/session";
import { isValidShopDomain, shopifyConfigured } from "@/lib/shopify-config";
import { exchangeAccessToken, verifyShopifyHmac } from "@/lib/shopify-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function redirectHome(request: Request, sessionId?: string, shop?: string) {
  const apiKey = process.env.SHOPIFY_API_KEY?.trim() ?? "";
  const location = shop && apiKey ? `https://${shop}/admin/apps/${apiKey}` : "/";
  const response = new Response(null, {
    status: 302,
    headers: { Location: location, "Cache-Control": "private, no-store" },
  });
  if (sessionId) response.headers.append("Set-Cookie", sessionCookie(sessionId, request));
  response.headers.append("Set-Cookie", clearOauthStateCookie(request));
  return response;
}

function restartAuth(shop: string) {
  return new Response(null, {
    status: 302,
    headers: {
      Location: `/api/auth?shop=${encodeURIComponent(shop)}`,
      "Cache-Control": "private, no-store",
    },
  });
}

function connectError(message: string) {
  return new Response(null, {
    status: 302,
    headers: {
      Location: `/connect?error=${encodeURIComponent(message)}`,
      "Cache-Control": "private, no-store",
    },
  });
}

export async function GET(request: Request) {
  try {
    return await finishShopifySignIn(request);
  } catch (error) {
    console.error("Shopify callback failed", error instanceof Error ? error.message : "unknown error");
    const shop = new URL(request.url).searchParams.get("shop")?.trim().toLowerCase() ?? "";
    if (isValidShopDomain(shop)) return restartAuth(shop);
    return connectError("Shopify sign-in did not finish. Try connecting the store again.");
  }
}

async function finishShopifySignIn(request: Request) {
  const limited = await enforceRateLimit(request, "auth-callback", 20);
  if (limited) return limited;
  if (!shopifyConfigured()) {
    return connectError("Shopify connection is not configured on this server yet.");
  }

  const url = new URL(request.url);
  const shop = url.searchParams.get("shop")?.trim().toLowerCase() ?? "";
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  if (!isValidShopDomain(shop) || !code || !state) {
    return connectError("Shopify did not return a complete sign-in response. Try connecting again.");
  }
  if (!verifyShopifyHmac(url.searchParams)) {
    return new Response("Shopify HMAC check failed.", { status: 401 });
  }

  const db = await prisma();
  const stored = await db.oAuthState.findUnique({ where: { id: state } });
  const cookieState = await readOauthStateCookie();
  const cookieMatches = cookieState?.state === state && cookieState.shop === shop;
  if (!cookieMatches) {
    return restartAuth(shop);
  }

  if (stored?.sessionId) {
    const existing = await db.session.findUnique({ where: { id: stored.sessionId } });
    if (existing?.accessToken && existing.expiresAt && existing.expiresAt.getTime() > Date.now()) {
      return redirectHome(request, existing.id, shop);
    }
  }

  const stateMatches = Boolean(stored && stored.shop === shop && !stored.consumedAt);
  if (!stateMatches) {
    return restartAuth(shop);
  }

  try {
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
    const existingShop =
      (await db.shop.findUnique({ where: { id: shop } })) ??
      (await db.shop.findUnique({ where: { domain: shop } }));
    if (existingShop) {
      await db.shop.update({
        where: { id: existingShop.id },
        data: {
          accessToken: token.accessToken,
          refreshToken: token.refreshToken,
          tokenExpiresAt: token.expiresAt,
        },
      });
    } else {
      await db.shop.create({
        data: {
          id: shop,
          domain: shop,
          name: shop.replace(".myshopify.com", ""),
          accessToken: token.accessToken,
          refreshToken: token.refreshToken,
          tokenExpiresAt: token.expiresAt,
        },
      });
    }
    await db.oAuthState.update({
      where: { id: state },
      data: { sessionId, consumedAt: new Date() },
    });
    return redirectHome(request, sessionId, shop);
  } catch {
    return restartAuth(shop);
  }
}
