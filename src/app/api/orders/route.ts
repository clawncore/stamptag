import { DEMO_PURCHASE_ORDERS, DEMO_TRANSFERS } from "@/lib/demo-store";
import { requireStoreAccess } from "@/lib/guard";
import { featureAllowed } from "@/lib/shop-context";
import { fetchShopifyPurchaseOrders, fetchShopifyTransfers } from "@/lib/shopify-admin";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await requireStoreAccess(request);
  if ("error" in access) return access.error;
  const context = access.context;
  if (!featureAllowed(context, "purchaseOrders")) {
    return json({ error: "Purchase orders and transfers are unavailable on this plan.", orders: [], upgrade: true }, 402);
  }
  if (context.mode === "shopify" && context.accessToken) {
    try {
      const [orders, transfers] = await Promise.all([
        fetchShopifyPurchaseOrders(context.domain, context.accessToken),
        fetchShopifyTransfers(context.domain, context.accessToken).catch(() => []),
      ]);
      return json({ orders: [...orders, ...transfers] });
    } catch (error) {
      console.error("order load failed", error instanceof Error ? error.message : "unknown error");
      return json({ orders: [] });
    }
  }
  if (context.mode !== "demo") return json({ orders: [] });
  const orders = [...DEMO_PURCHASE_ORDERS, ...DEMO_TRANSFERS].map(({ lines: _lines, ...summary }) => summary);
  return json({ orders });
}
