import { prisma } from "@/lib/db";
import { verifyShopifyWebhookHmac } from "@/lib/shopify-webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CompliancePayload = {
  shop_domain?: string;
  shop_id?: number;
};

async function deleteShopData(shopDomain: string) {
  const db = await prisma();
  await db.session.deleteMany({ where: { shop: shopDomain } });
  await db.oAuthState.deleteMany({ where: { shop: shopDomain } });
  await db.shop.deleteMany({ where: { OR: [{ id: shopDomain }, { domain: shopDomain }] } });
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  if (!verifyShopifyWebhookHmac(rawBody, request.headers.get("x-shopify-hmac-sha256"))) {
    return new Response("Invalid webhook HMAC.", { status: 401 });
  }

  const topic = request.headers.get("x-shopify-topic")?.trim() ?? "";
  let payload: CompliancePayload = {};
  try {
    payload = JSON.parse(rawBody) as CompliancePayload;
  } catch {
    return new Response("Invalid webhook payload.", { status: 400 });
  }

  const shop = payload.shop_domain?.trim().toLowerCase() ?? "";
  if (topic === "shop/redact") {
    if (!shop) return new Response("Missing shop domain.", { status: 400 });
    await deleteShopData(shop);
    return new Response(null, { status: 200 });
  }

  if (topic === "customers/data_request" || topic === "customers/redact") {
    return new Response(null, { status: 200 });
  }

  return new Response("Unsupported webhook topic.", { status: 400 });
}
