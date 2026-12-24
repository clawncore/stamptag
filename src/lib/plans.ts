import type { PlanId } from "./types";

export const PLANS: Record<
  PlanId,
  {
    id: PlanId;
    name: string;
    priceLabel: string;
    monthlyLabels: number | null;
    purchaseOrders: boolean;
    csv: boolean;
    multiTemplate: boolean;
    staff: boolean;
  }
> = {
  free: {
    id: "free",
    name: "Free",
    priceLabel: "$0",
    monthlyLabels: 200,
    purchaseOrders: false,
    csv: false,
    multiTemplate: false,
    staff: false,
  },
  pro: {
    id: "pro",
    name: "Pro",
    priceLabel: "$9/mo",
    monthlyLabels: null,
    purchaseOrders: true,
    csv: true,
    multiTemplate: false,
    staff: false,
  },
  plus: {
    id: "plus",
    name: "Plus",
    priceLabel: "$19/mo",
    monthlyLabels: null,
    purchaseOrders: true,
    csv: true,
    multiTemplate: true,
    staff: true,
  },
};

export function isPlanId(value: string): value is PlanId {
  return value === "free" || value === "pro" || value === "plus";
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
