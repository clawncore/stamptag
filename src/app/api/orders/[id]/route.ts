import { DEMO_PURCHASE_ORDERS, DEMO_TRANSFERS } from "@/lib/demo-store";
import { requireStoreAccess } from "@/lib/guard";
import { featureAllowed } from "@/lib/shop-context";
import { fetchShopifyPurchaseOrderLines } from "@/lib/shopify-admin";
import { badRequest, json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await requireStoreAccess(request);
  if ("error" in access) return access.error;
  const shop = access.context;
  if (!featureAllowed(shop, "purchaseOrders")) {
    return json({ error: "Purchase orders and transfers are unavailable on this plan.", upgrade: true }, 402);
  }
  const { id } = await context.params;
  if (!id || id.length > 200) return badRequest("Invalid order id");

  if (shop.mode === "shopify" && shop.accessToken) {
    const lines = await fetchShopifyPurchaseOrderLines(shop.domain, shop.accessToken, id);
    return json({ id, lines });
  }

  if (shop.mode !== "demo") return json({ error: "Order not found" }, 404);
  const order = [...DEMO_PURCHASE_ORDERS, ...DEMO_TRANSFERS].find((item) => item.id === id);
  if (!order) return json({ error: "Order not found" }, 404);
  return json({ id: order.id, name: order.name, lines: order.lines });
}
