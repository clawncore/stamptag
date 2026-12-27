import { cookies } from "next/headers";
import { prisma } from "./db";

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

export async function readMerchantSession(): Promise<MerchantSession | null> {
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

export async function deleteMerchantSession(sessionId: string | null | undefined) {
  if (!sessionId) return;
  const db = await prisma();
  await db.session.deleteMany({ where: { id: sessionId } });
}

export async function currentSessionId(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(SESSION_COOKIE)?.value?.trim() || null;
}
