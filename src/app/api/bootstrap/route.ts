import { PRESETS } from "@/lib/presets";
import { PLANS, managedPricingUrl, remainingLabels, storeHandleFromDomain, usageLabel } from "@/lib/plans";
import { featureAllowed, getShopContext, loadCatalog, usageFor } from "@/lib/shop-context";
import { findDuplicateBarcodes } from "@/lib/barcodes";
import { prisma } from "@/lib/db";
import { DEMO_COLLECTIONS } from "@/lib/demo-store";
import { fetchShopifyCollections } from "@/lib/shopify-admin";
import { shopifyAppHandle, shopifyConfigured } from "@/lib/shopify-config";
import { json } from "@/lib/http";
import { DEFAULT_DESIGN } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return await loadBootstrap();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load the label printer";
    console.error("bootstrap failed", message);
    return json({ error: "Could not load the label printer" }, 500);
  }
}

async function loadBootstrap() {
  const context = await getShopContext();
  const usage = await usageFor(context.shopId);

  if (context.mode === "setup") {
    return json({
      mode: "setup",
      shopifyConfigured: true,
      shop: { id: "", domain: "", name: "Connect a Shopify store", currency: "USD" },
      plan: "free",
      plans: PLANS,
      usage: {
        ...usage,
        remaining: remainingLabels("free", 0),
        limit: PLANS.free.monthlyLabels,
        label: usageLabel("free", 0),
      },
      features: {
        purchaseOrders: false,
        csv: false,
        templates: false,
        compareAt: false,
        customDimensions: false,
        logo: false,
        multiTemplate: false,
      },
      presets: PRESETS,
      collections: [],
      catalog: [],
      duplicates: [],
      templates: [],
      defaultDesign: DEFAULT_DESIGN,
      hasLogo: false,
      pricingUrl: null,
      appHandle: shopifyAppHandle(),
    });
  }

  const db = await prisma();
  const [catalog, templates] = await Promise.all([
    loadCatalog(context),
    db.labelTemplate.findMany({ where: { shopId: context.shopId }, orderBy: { updatedAt: "desc" } }),
  ]);

  let collections = context.mode === "demo" ? DEMO_COLLECTIONS : [];
  if (context.mode === "shopify" && context.accessToken) {
    collections = await fetchShopifyCollections(context.domain, context.accessToken);
  }

  const pricingUrl =
    context.mode === "shopify"
      ? managedPricingUrl(storeHandleFromDomain(context.domain), shopifyAppHandle())
      : null;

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
    plans: PLANS,
    usage: {
      ...usage,
      remaining: remainingLabels(context.plan, usage.labelsPrinted),
      limit: PLANS[context.plan].monthlyLabels,
      label: usageLabel(context.plan, usage.labelsPrinted),
    },
    features: {
      purchaseOrders: featureAllowed(context, "purchaseOrders"),
      csv: featureAllowed(context, "csv"),
      templates: featureAllowed(context, "templates"),
      compareAt: featureAllowed(context, "compareAt"),
      customDimensions: featureAllowed(context, "customDimensions"),
      logo: featureAllowed(context, "logo"),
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
    hasLogo: context.hasLogo,
    pricingUrl,
    appHandle: shopifyAppHandle(),
  });
}
