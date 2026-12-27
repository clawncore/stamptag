import { cookies } from "next/headers";
import { prisma } from "./db";
import { demoModeAllowed } from "./demo-mode";
import { DEMO_SHOP, applyBarcodeOverrides, demoVariants } from "./demo-store";
import { currentYearMonth, isPlanId, planAllows, planFromSubscriptionName, type PlanFeature } from "./plans";
import { readMerchantSession } from "./session";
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
  const existing =
    (await db.shop.findUnique({ where: { id: context.shopId } })) ??
    (context.domain ? await db.shop.findUnique({ where: { domain: context.domain } }) : null);
  if (existing) {
    if (context.accessToken && existing.accessToken !== context.accessToken) {
      return db.shop.update({
        where: { id: existing.id },
        data: { accessToken: context.accessToken },
      });
    }
    return existing;
  }
  try {
    return await db.shop.create({
      data: {
        id: context.shopId,
        domain: context.domain,
        name: context.name,
        currency: context.currency,
        plan: context.plan ?? "free",
        accessToken: context.accessToken,
      },
    });
  } catch (error) {
    const raced =
      (await db.shop.findUnique({ where: { id: context.shopId } })) ??
      (context.domain ? await db.shop.findUnique({ where: { domain: context.domain } }) : null);
    if (raced) return raced;
    throw error;
  }
}

export async function getShopContext(): Promise<ShopContext> {
  const session = await readMerchantSession();
  if (session) {
    const db = await prisma();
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

  if (demoModeAllowed()) {
    const jar = await cookies();
    const demoPlan = jar.get("demo_plan")?.value;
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

export async function printedFor(shopId: string) {
  if (shopId === "setup") return {};
  const db = await prisma();
  const rows = await db.printedVariant.findMany({ where: { shopId } });
  return Object.fromEntries(
    rows.map((row) => [
      row.variantId,
      { labelsPrinted: row.labelsPrinted, lastPrintedAt: row.lastPrintedAt.toISOString() },
    ]),
  );
}

export async function addPrinted(shopId: string, items: Array<{ variantId: string; quantity: number }>) {
  if (shopId === "setup" || items.length === 0) return;
  const db = await prisma();
  const printedAt = new Date();
  await db.$transaction(
    items.map((item) =>
      db.printedVariant.upsert({
        where: { shopId_variantId: { shopId, variantId: item.variantId } },
        create: {
          shopId,
          variantId: item.variantId,
          labelsPrinted: item.quantity,
          lastPrintedAt: printedAt,
        },
        update: {
          labelsPrinted: { increment: item.quantity },
          lastPrintedAt: printedAt,
        },
      }),
    ),
  );
}

export { planFromSubscriptionName };
