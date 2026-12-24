import type { PlanId } from "./types";

export type PlanFeature =
  | "purchaseOrders"
  | "csv"
  | "templates"
  | "compareAt"
  | "customDimensions"
  | "logo"
  | "multiTemplate";

export const PLANS: Record<
  PlanId,
  {
    id: PlanId;
    name: string;
    priceLabel: string;
    monthlyLabels: number | null;
    purchaseOrders: boolean;
    csv: boolean;
    templates: boolean;
    compareAt: boolean;
    customDimensions: boolean;
    logo: boolean;
    multiTemplate: boolean;
    staff: boolean;
    features: string[];
  }
> = {
  free: {
    id: "free",
    name: "Free",
    priceLabel: "$0/mo",
    monthlyLabels: 200,
    purchaseOrders: true,
    csv: false,
    templates: false,
    compareAt: true,
    customDimensions: false,
    logo: false,
    multiTemplate: false,
    staff: false,
    features: [
      "Up to 200 labels/month",
      "Purchase Order & Transfer printing",
      "Standard Avery & thermal sizes",
      "Start-sticker offset",
      "Duplicate-safe barcode generator",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    priceLabel: "$9/mo",
    monthlyLabels: null,
    purchaseOrders: true,
    csv: true,
    templates: true,
    compareAt: true,
    customDimensions: false,
    logo: false,
    multiTemplate: false,
    staff: false,
    features: [
      "Unlimited labels",
      "CSV bulk batches",
      "Saved templates",
      "Compare-at price tags",
    ],
  },
  plus: {
    id: "plus",
    name: "Plus",
    priceLabel: "$19/mo",
    monthlyLabels: null,
    purchaseOrders: true,
    csv: true,
    templates: true,
    compareAt: true,
    customDimensions: true,
    logo: true,
    multiTemplate: true,
    staff: true,
    features: [
      "Multi-location & team templates",
      "Custom dimensions & logo upload",
      "Priority support",
    ],
  },
};

export function isPlanId(value: string): value is PlanId {
  return value === "free" || value === "pro" || value === "plus";
}

export function planAllows(plan: PlanId, feature: PlanFeature): boolean {
  return PLANS[plan][feature];
}

export function currentYearMonth(date = new Date()): string {
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${date.getUTCFullYear()}-${month}`;
}

export function remainingLabels(plan: PlanId, used: number): number | null {
  const limit = PLANS[plan].monthlyLabels;
  if (limit == null) return null;
  return Math.max(0, limit - used);
}

export function usageLabel(plan: PlanId, used: number): string {
  const limit = PLANS[plan].monthlyLabels;
  if (limit == null) return `${used} labels printed this month`;
  if (used > limit) return `${used} labels printed this month · Free limit ${limit}`;
  return `${used} / ${limit} labels printed this month`;
}

export function planFromSubscriptionName(name: string): PlanId | null {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return null;
  if (normalized.includes("plus")) return "plus";
  if (normalized.includes("pro")) return "pro";
  if (normalized.includes("free")) return "free";
  return null;
}

export function managedPricingUrl(storeHandle: string, appHandle: string): string {
  return `https://admin.shopify.com/store/${storeHandle}/charges/${appHandle}/pricing_plans`;
}

export function storeHandleFromDomain(domain: string): string {
  return domain.replace(/\.myshopify\.com$/i, "");
}
