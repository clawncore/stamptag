import { prisma } from "@/lib/db";
import { enforceRateLimit } from "@/lib/rate-limit";
import { oauthStateCookie } from "@/lib/session";
import { isValidShopDomain, normalizeShopDomain, shopifyAppUrl, shopifyConfigured } from "@/lib/shopify-config";
import { buildAuthorizeUrl, createOAuthState } from "@/lib/shopify-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function connectRedirect(message?: string) {
  const location = message ? `/?error=${encodeURIComponent(message)}` : "/";
  return new Response(null, {
    status: 302,
    headers: { Location: location, "Cache-Control": "private, no-store" },
  });
}

export async function GET(request: Request) {
  try {
    const limited = await enforceRateLimit(request, "auth", 20);
    if (limited) return limited;
    if (!shopifyConfigured() || !shopifyAppUrl()) {
      return connectRedirect("Shopify connection is not configured on this server yet.");
    }
    const shop = normalizeShopDomain(new URL(request.url).searchParams.get("shop") ?? "");
    if (!isValidShopDomain(shop)) {
      return connectRedirect("Enter a shop domain like example.myshopify.com");
    }

    const state = createOAuthState();
    const db = await prisma();
    await db.oAuthState.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 60 * 60 * 1000) } } });
    await db.oAuthState.create({ data: { id: state, shop } });
    return new Response(null, {
      status: 302,
      headers: {
        Location: buildAuthorizeUrl(shop, state),
        "Cache-Control": "private, no-store",
        "Set-Cookie": oauthStateCookie(state, shop, request),
      },
    });
  } catch (error) {
    console.error("Shopify sign-in start failed", error instanceof Error ? error.message : "unknown error");
    return connectRedirect("Shopify sign-in did not start. Try connecting the store again.");
  }
}
