import { prisma } from "@/lib/db";
import { badRequest, json } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";
import { isValidShopDomain, shopifyAppUrl, shopifyConfigured } from "@/lib/shopify-config";
import { buildAuthorizeUrl, createOAuthState } from "@/lib/shopify-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = await enforceRateLimit(request, "auth", 20);
  if (limited) return limited;
  if (!shopifyConfigured()) {
    return json({ error: "Shopify credentials are not configured." }, 400);
  }
  if (!shopifyAppUrl()) {
    return json({ error: "SHOPIFY_APP_URL must be set before connecting a store." }, 400);
  }
  const shop = new URL(request.url).searchParams.get("shop")?.trim().toLowerCase() ?? "";
  if (!isValidShopDomain(shop)) return badRequest("Enter a shop domain like example.myshopify.com");

  const state = createOAuthState();
  const db = await prisma();
  await db.oAuthState.create({ data: { id: state, shop } });
  return Response.redirect(buildAuthorizeUrl(shop, state));
}
