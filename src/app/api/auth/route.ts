import { prisma } from "@/lib/db";
import { enforceRateLimit } from "@/lib/rate-limit";
import { oauthStateCookie } from "@/lib/session";
import { isValidShopDomain, normalizeShopDomain, shopifyAppUrl, shopifyConfigured } from "@/lib/shopify-config";
import { buildAuthorizeUrl, createOAuthState } from "@/lib/shopify-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function connectRedirect(message?: string) {
  const location = message ? `/connect?error=${encodeURIComponent(message)}` : "/connect";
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
    const authorizeUrl = buildAuthorizeUrl(shop, state);
    const cookie = oauthStateCookie(state, shop, request);
    if (request.headers.get("sec-fetch-dest") === "iframe") {
      const safeUrl = authorizeUrl.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
      return new Response(
        `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Continue to Shopify</title></head><body><p>Shopify sign-in continues in the main window.</p><p><a href="${safeUrl}" target="_top" rel="noopener">Continue to Shopify</a></p><script>window.top.location.href=${JSON.stringify(authorizeUrl)};</script></body></html>`,
        {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "private, no-store",
            "Set-Cookie": cookie,
          },
        },
      );
    }
    return new Response(null, {
      status: 302,
      headers: {
        Location: authorizeUrl,
        "Cache-Control": "private, no-store",
        "Set-Cookie": cookie,
      },
    });
  } catch (error) {
    console.error("Shopify sign-in start failed", error instanceof Error ? error.message : "unknown error");
    return connectRedirect("Shopify sign-in did not start. Try connecting the store again.");
  }
}
