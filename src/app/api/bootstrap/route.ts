import { PRESETS } from "@/lib/presets";
import { PLANS, managedPricingUrl, remainingLabels, storeHandleFromDomain, usageLabel } from "@/lib/plans";
import { requireStoreAccess } from "@/lib/guard";
import { featureAllowed, loadCatalog, printedFor, usageFor } from "@/lib/shop-context";
import { findDuplicateBarcodes } from "@/lib/barcodes";
import { prisma } from "@/lib/db";
import { DEMO_COLLECTIONS } from "@/lib/demo-store";
import { fetchShopifyCollections } from "@/lib/shopify-admin";
import { shopifyAppHandle, shopifyConfigured } from "@/lib/shopify-config";
import { json } from "@/lib/http";
import { DEFAULT_DESIGN } from "@/lib/types";

function merchantCatalogError(message: string) {
  if (/access denied|ACCESS_DENIED|not approved for/i.test(message)) {
    return "This store has not granted StampTag permission to read products. Reconnect the store and approve the requested permissions.";
  }
  if (/returned 401|Invalid API key or access token/i.test(message)) {
    return "Shopify sign-in expired. Reconnect the store and try again.";
  }
  return "Products could not be loaded from Shopify. Try again.";
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    return await loadBootstrap(request);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load the label printer";
    console.error("bootstrap failed", message);
    return json({ error: "Could not load the label printer" }, 500);
  }
}

async function loadBootstrap(request: Request) {
  const access = await requireStoreAccess(request);
  if ("error" in access) return access.error;
  const context = access.context;
  const usage = await usageFor(context.shopId);
  const printed = await printedFor(context.shopId);

  const db = await prisma();
  const templates = await db.labelTemplate.findMany({ where: { shopId: context.shopId }, orderBy: { updatedAt: "desc" } });

  let catalog: Awaited<ReturnType<typeof loadCatalog>> = [];
  let catalogError: string | null = null;
  try {
    catalog = await loadCatalog(context);
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    console.error("catalog load failed", message);
    catalogError = merchantCatalogError(message);
  }

  let collections = context.mode === "demo" ? DEMO_COLLECTIONS : [];
  if (context.mode === "shopify" && context.accessToken) {
    try {
      collections = await fetchShopifyCollections(context.domain, context.accessToken);
    } catch (error) {
      console.error("collection load failed", error instanceof Error ? error.message : "unknown error");
    }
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
    printed,
    catalogError,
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
