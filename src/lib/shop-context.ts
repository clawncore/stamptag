import { cookies } from "next/headers";
import { prisma } from "./db";
import { DEMO_SHOP, applyBarcodeOverrides, demoVariants } from "./demo-store";
import { currentYearMonth, isPlanId, planAllows, planFromSubscriptionName, type PlanFeature } from "./plans";
import { shopifyConfigured } from "./shopify-config";
import type { CatalogVariant, PlanId } from "./types";
import { fetchShopifyCatalog, fetchActivePlan } from "./shopify-admin";

export type ShopMode = "demo" | "shopify" | "setup";

export type ShopContext = {
  mode: ShopMode;
  shopId: string;
  domain: string;
  name: string;
  currency: string;
  plan: PlanId;
  accessToken: string | null;
  hasLogo: boolean;
};

export async function ensureShop(context: Omit<ShopContext, "plan" | "hasLogo"> & { plan?: PlanId }) {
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

  if (shopifyConfigured()) {
    if (sessionId) {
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
        let plan = isPlanId(shop.plan) ? shop.plan : "free";
        const livePlan = await fetchActivePlan(session.shop, session.accessToken).catch(() => null);
        if (livePlan && livePlan !== plan) {
          await db.shop.update({ where: { id: shop.id }, data: { plan: livePlan } });
          plan = livePlan;
        } else if (livePlan) {
          plan = livePlan;
        }
        return {
          mode: "shopify",
          shopId: shop.id,
          domain: shop.domain,
          name: shop.name,
          currency: shop.currency,
          plan,
          accessToken: session.accessToken,
          hasLogo: Boolean(shop.logoData),
        };
      }
    }

    return {
      mode: "setup",
      shopId: "setup",
      domain: "",
      name: "Connect a Shopify store",
      currency: "USD",
      plan: "free",
      accessToken: null,
      hasLogo: false,
    };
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
    hasLogo: Boolean(shop.logoData),
  };
}

export function featureAllowed(context: ShopContext, feature: PlanFeature): boolean {
  if (context.mode === "setup") return false;
  return planAllows(context.plan, feature);
}

export async function loadCatalog(context: ShopContext): Promise<CatalogVariant[]> {
  if (context.mode === "setup") return [];
  const db = await prisma();
  const overrides = await db.barcodeOverride.findMany({ where: { shopId: context.shopId } });
  if (context.mode === "shopify" && context.accessToken) {
    const live = await fetchShopifyCatalog(context.domain, context.accessToken);
    return applyBarcodeOverrides(live, overrides);
  }
  if (context.mode !== "demo") return [];
  return applyBarcodeOverrides(demoVariants(), overrides);
}

export async function usageFor(shopId: string) {
  if (shopId === "setup") return { yearMonth: currentYearMonth(), labelsPrinted: 0 };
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

export { planFromSubscriptionName };
