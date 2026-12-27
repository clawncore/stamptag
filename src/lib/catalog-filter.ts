import { printedCount, type PrintedRecord } from "./print-track";
import type { CatalogVariant } from "./types";

export type PrintFilter = "all" | "unprinted" | "printed" | "printed-today";
export type StockFilter = "all" | "in-stock" | "out-of-stock";
export type BarcodeFilter = "all" | "has-barcode" | "missing";
export type JobFilter = "all" | "selected";

export type CatalogFilters = {
  query: string;
  collectionId: string;
  print: PrintFilter;
  stock: StockFilter;
  barcode: BarcodeFilter;
  job: JobFilter;
};

export function printedOnDay(record: PrintedRecord | undefined, day: Date): boolean {
  if (!record || record.labelsPrinted <= 0) return false;
  const when = new Date(record.lastPrintedAt);
  if (Number.isNaN(when.getTime())) return false;
  return when.getFullYear() === day.getFullYear() && when.getMonth() === day.getMonth() && when.getDate() === day.getDate();
}

export function matchesCatalogFilters(
  variant: CatalogVariant,
  filters: CatalogFilters,
  printed: Record<string, PrintedRecord> | undefined,
  quantities: Record<string, number>,
  day = new Date(),
): boolean {
  if (filters.collectionId !== "all" && !variant.collectionIds.includes(filters.collectionId)) return false;
  if (filters.stock === "in-stock" && variant.inventoryQuantity <= 0) return false;
  if (filters.stock === "out-of-stock" && variant.inventoryQuantity > 0) return false;
  const hasBarcode = Boolean(variant.barcode.trim());
  if (filters.barcode === "missing" && hasBarcode) return false;
  if (filters.barcode === "has-barcode" && !hasBarcode) return false;
  const alreadyPrinted = printedCount(printed, variant.id) > 0;
  if (filters.print === "unprinted" && alreadyPrinted) return false;
  if (filters.print === "printed" && !alreadyPrinted) return false;
  if (filters.print === "printed-today" && !printedOnDay(printed?.[variant.id], day)) return false;
  if (filters.job === "selected" && (quantities[variant.id] ?? 0) <= 0) return false;
  const needle = filters.query.trim().toLowerCase();
  if (!needle) return true;
  return [variant.productTitle, variant.variantTitle, variant.sku, variant.barcode].join(" ").toLowerCase().includes(needle);
}

export function filtersAreActive(filters: Omit<CatalogFilters, "query">): boolean {
  return (
    filters.collectionId !== "all" ||
    filters.print !== "all" ||
    filters.stock !== "all" ||
    filters.barcode !== "all" ||
    filters.job !== "all"
  );
}
