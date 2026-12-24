import { PRESETS } from "@/lib/presets";
import { PLANS, remainingLabels } from "@/lib/plans";
import { featureAllowed, getShopContext, loadCatalog, usageFor } from "@/lib/shop-context";
import { findDuplicateBarcodes } from "@/lib/barcodes";
import { prisma } from "@/lib/db";
import { DEMO_COLLECTIONS } from "@/lib/demo-store";
import { fetchShopifyCollections } from "@/lib/shopify-admin";
import { shopifyConfigured } from "@/lib/shopify-config";
import { json } from "@/lib/http";
import { DEFAULT_DESIGN } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const context = await getShopContext();
  const db = await prisma();
  const [catalog, usage, templates] = await Promise.all([
    loadCatalog(context),
    usageFor(context.shopId),
    db.labelTemplate.findMany({ where: { shopId: context.shopId }, orderBy: { updatedAt: "desc" } }),
  ]);

  let collections = DEMO_COLLECTIONS;
  if (context.mode === "shopify" && context.accessToken) {
    collections = await fetchShopifyCollections(context.domain, context.accessToken);
  }

  return json({
    mode: context.mode,
    shopifyConfigured: shopifyConfigured(),
    shop: {
      id: context.shopId,
      domain: context.domain,
      name: context.name,
      currency: context.currency,
    },
    plan: context.plan,
    demoUnlock: context.demoUnlock,
    plans: PLANS,
    usage: {
      ...usage,
      remaining: remainingLabels(context.plan, usage.labelsPrinted),
      limit: PLANS[context.plan].monthlyLabels,
    },
    features: {
      purchaseOrders: featureAllowed(context, "purchaseOrders"),
      csv: featureAllowed(context, "csv"),
      multiTemplate: featureAllowed(context, "multiTemplate"),
    },
    presets: PRESETS,
    collections,
    catalog,
    duplicates: findDuplicateBarcodes(catalog),
    templates: templates.map((template) => ({
      id: template.id,
      name: template.name,
      isDefault: template.isDefault,
      config: JSON.parse(template.config),
      updatedAt: template.updatedAt,
    })),
    defaultDesign: DEFAULT_DESIGN,
  });
}
