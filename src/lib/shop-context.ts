import { cookies } from "next/headers";
import { prisma } from "./db";
import { DEMO_SHOP, applyBarcodeOverrides, demoVariants } from "./demo-store";
import { currentYearMonth, isPlanId, PLANS } from "./plans";
import { shopifyConfigured } from "./shopify-config";
import type { CatalogVariant, PlanId } from "./types";
import { fetchShopifyCatalog } from "./shopify-admin";

export type ShopContext = {
  mode: "demo" | "shopify";
  shopId: string;
  domain: string;
  name: string;
  currency: string;
  plan: PlanId;
  accessToken: string | null;
  demoUnlock: boolean;
};

export async function ensureShop(context: Omit<ShopContext, "plan" | "demoUnlock"> & { plan?: PlanId }) {
  const db = await prisma();
  const existing = await db.shop.findUnique({ where: { id: context.shopId } });
  if (existing) return existing;
  return db.shop.create({
    data: {
      id: context.shopId,
      domain: context.domain,
      name: context.name,
      currency: context.currency,
      plan: context.plan ?? "free",
      accessToken: context.accessToken,
    },
  });
}

export async function getShopContext(): Promise<ShopContext> {
  const jar = await cookies();
  const sessionId = jar.get("label_session")?.value;
  const demoPlan = jar.get("demo_plan")?.value;
  const demoUnlock = jar.get("demo_unlock")?.value !== "0";

  if (shopifyConfigured() && sessionId) {
    const db = await prisma();
    const session = await db.session.findUnique({ where: { id: sessionId } });
    if (session?.accessToken) {
      const shop = await ensureShop({
        mode: "shopify",
        shopId: session.shop,
        domain: session.shop,
        name: session.shop.replace(".myshopify.com", ""),
        currency: "USD",
        accessToken: session.accessToken,
      });
      const plan = isPlanId(shop.plan) ? shop.plan : "free";
      return {
        mode: "shopify",
        shopId: shop.id,
        domain: shop.domain,
        name: shop.name,
        currency: shop.currency,
        plan,
        accessToken: session.accessToken,
        demoUnlock: false,
      };
    }
  }

  const shop = await ensureShop({
    mode: "demo",
    shopId: DEMO_SHOP.id,
    domain: DEMO_SHOP.domain,
    name: DEMO_SHOP.name,
    currency: DEMO_SHOP.currency,
    accessToken: null,
    plan: "free",
  });
  const plan = demoPlan && isPlanId(demoPlan) ? demoPlan : isPlanId(shop.plan) ? shop.plan : "free";
  return {
    mode: "demo",
    shopId: shop.id,
    domain: shop.domain,
    name: shop.name,
    currency: shop.currency,
    plan,
    accessToken: null,
    demoUnlock,
  };
}

export function featureAllowed(context: ShopContext, feature: "purchaseOrders" | "csv" | "multiTemplate"): boolean {
  if (context.mode === "demo" && context.demoUnlock) return true;
  return PLANS[context.plan][feature];
}

export async function loadCatalog(context: ShopContext): Promise<CatalogVariant[]> {
  const db = await prisma();
  const overrides = await db.barcodeOverride.findMany({ where: { shopId: context.shopId } });
  if (context.mode === "shopify" && context.accessToken) {
    const live = await fetchShopifyCatalog(context.domain, context.accessToken);
    return applyBarcodeOverrides(live, overrides);
  }
  return applyBarcodeOverrides(demoVariants(), overrides);
}

export async function usageFor(shopId: string) {
  const db = await prisma();
  const yearMonth = currentYearMonth();
  const row = await db.usageMonth.findUnique({
    where: { shopId_yearMonth: { shopId, yearMonth } },
  });
  return { yearMonth, labelsPrinted: row?.labelsPrinted ?? 0 };
}

export async function addUsage(shopId: string, labels: number) {
  const db = await prisma();
  const yearMonth = currentYearMonth();
  const id = `${shopId}:${yearMonth}`;
  await db.usageMonth.upsert({
    where: { shopId_yearMonth: { shopId, yearMonth } },
    create: { id, shopId, yearMonth, labelsPrinted: labels },
    update: { labelsPrinted: { increment: labels } },
  });
}
