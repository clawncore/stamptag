import { cookies, headers } from "next/headers";
import { prisma } from "./db";
import { bearerToken, shopFromIdToken } from "./shopify-id-token";
import { exchangeIdToken, refreshAccessToken, type ShopifyAccessToken } from "./shopify-oauth";

export const SESSION_COOKIE = "label_session";
export const OAUTH_STATE_COOKIE = "label_oauth_state";
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

export type MerchantSession = {
  id: string;
  shop: string;
  accessToken: string;
  expiresAt: Date;
};

function requestIsHttps(request?: Request): boolean {
  if (!request) return process.env.NODE_ENV === "production";
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwarded) return forwarded === "https";
  return new URL(request.url).protocol === "https:";
}

export function sessionCookie(sessionId: string, request?: Request, maxAge = SESSION_TTL_MS / 1000): string {
  const secure = process.env.NODE_ENV === "production" || requestIsHttps(request);
  const sameSite = secure ? "None" : "Lax";
  const parts = [
    `${SESSION_COOKIE}=${sessionId}`,
    "Path=/",
    "HttpOnly",
    `SameSite=${sameSite}`,
    `Max-Age=${Math.max(0, Math.floor(maxAge))}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function clearSessionCookie(request?: Request): string {
  return sessionCookie("", request, 0);
}

function cookieFlags(request: Request | undefined, maxAge: number): string[] {
  const secure = process.env.NODE_ENV === "production" || requestIsHttps(request);
  const sameSite = secure ? "None" : "Lax";
  const parts = ["Path=/", "HttpOnly", `SameSite=${sameSite}`, `Max-Age=${Math.max(0, Math.floor(maxAge))}`];
  if (secure) parts.push("Secure");
  return parts;
}

export function oauthStateCookie(state: string, shop: string, request?: Request): string {
  return [`${OAUTH_STATE_COOKIE}=${state}.${shop}`, ...cookieFlags(request, OAUTH_STATE_TTL_MS / 1000)].join("; ");
}

export function clearOauthStateCookie(request?: Request): string {
  return [`${OAUTH_STATE_COOKIE}=`, ...cookieFlags(request, 0)].join("; ");
}

export async function readOauthStateCookie(): Promise<{ state: string; shop: string } | null> {
  const jar = await cookies();
  const raw = jar.get(OAUTH_STATE_COOKIE)?.value?.trim() ?? "";
  const split = raw.indexOf(".");
  if (split <= 0) return null;
  const state = raw.slice(0, split);
  const shop = raw.slice(split + 1);
  if (!state || !shop) return null;
  return { state, shop };
}

async function findShop(shop: string) {
  const db = await prisma();
  return (await db.shop.findUnique({ where: { id: shop } })) ?? (await db.shop.findUnique({ where: { domain: shop } }));
}

function shopTokenIsFresh(shop: { accessToken: string | null; tokenExpiresAt: Date | null } | null): boolean {
  return Boolean(shop?.accessToken && (!shop.tokenExpiresAt || shop.tokenExpiresAt.getTime() > Date.now() + 60_000));
}

async function saveShopToken(shop: string, token: ShopifyAccessToken) {
  const db = await prisma();
  const existing = await findShop(shop);
  const data = {
    accessToken: token.accessToken,
    refreshToken: token.refreshToken,
    tokenExpiresAt: token.expiresAt,
  };
  if (existing) {
    await db.shop.update({ where: { id: existing.id }, data });
    return;
  }
  await db.shop.create({
    data: {
      id: shop,
      domain: shop,
      name: shop.replace(".myshopify.com", ""),
      ...data,
    },
  });
}

async function readCookieSession(): Promise<MerchantSession | null> {
  const jar = await cookies();
  const sessionId = jar.get(SESSION_COOKIE)?.value?.trim() ?? "";
  if (!sessionId) return null;
  const db = await prisma();
  const session = await db.session.findUnique({ where: { id: sessionId } });
  if (!session?.accessToken || !session.expiresAt || session.expiresAt.getTime() <= Date.now()) {
    if (session) await db.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  return {
    id: session.id,
    shop: session.shop,
    accessToken: session.accessToken,
    expiresAt: session.expiresAt,
  };
}

async function withFreshCookieToken(session: MerchantSession): Promise<MerchantSession> {
  const shop = await findShop(session.shop);
  if (shopTokenIsFresh(shop) && shop?.accessToken) {
    if (shop.accessToken !== session.accessToken) {
      const db = await prisma();
      await db.session.update({ where: { id: session.id }, data: { accessToken: shop.accessToken } }).catch(() => undefined);
    }
    return { ...session, accessToken: shop.accessToken };
  }
  if (!shop?.refreshToken) return session;
  const token = await refreshAccessToken(session.shop, shop.refreshToken);
  await saveShopToken(session.shop, token);
  const db = await prisma();
  await db.session.update({ where: { id: session.id }, data: { accessToken: token.accessToken } }).catch(() => undefined);
  return { ...session, accessToken: token.accessToken };
}

export async function sessionFromIdToken(idToken: string): Promise<MerchantSession | null> {
  const shop = shopFromIdToken(idToken);
  if (!shop) return null;

  const existing = await findShop(shop);
  if (shopTokenIsFresh(existing) && existing?.accessToken) {
    return {
      id: `embedded:${shop}`,
      shop,
      accessToken: existing.accessToken,
      expiresAt: existing.tokenExpiresAt ?? new Date(Date.now() + SESSION_TTL_MS),
    };
  }

  const token = await exchangeIdToken(shop, idToken);
  await saveShopToken(shop, token);
  return {
    id: `embedded:${shop}`,
    shop,
    accessToken: token.accessToken,
    expiresAt: token.expiresAt ?? new Date(Date.now() + SESSION_TTL_MS),
  };
}

export async function readMerchantSession(): Promise<MerchantSession | null> {
  const idToken = bearerToken((await headers()).get("authorization"));
  if (idToken) {
    try {
      const embedded = await sessionFromIdToken(idToken);
      if (embedded) return embedded;
    } catch (error) {
      console.error("Embedded Shopify sign-in failed", error instanceof Error ? error.message : "unknown error");
    }
  }
  const cookieSession = await readCookieSession();
  if (!cookieSession) return null;
  try {
    return await withFreshCookieToken(cookieSession);
  } catch (error) {
    console.error("Shopify token refresh failed", error instanceof Error ? error.message : "unknown error");
    return cookieSession;
  }
}

export async function deleteMerchantSession(sessionId: string | null | undefined) {
  if (!sessionId) return;
  const db = await prisma();
  await db.session.deleteMany({ where: { id: sessionId } });
}

export async function currentSessionId(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(SESSION_COOKIE)?.value?.trim() || null;
}
