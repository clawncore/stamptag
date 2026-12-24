import type { CatalogVariant } from "./types";
import { normalizeBarcode } from "./barcodes";

export type CsvRow = {
  line: number;
  key: string;
  keyType: "sku" | "barcode";
  quantity: number;
};

export type CsvParseResult = {
  rows: CsvRow[];
  errors: Array<{ line: number; message: string }>;
};

export type CsvMatchResult = {
  matched: Array<{
    variantId: string;
    sku: string;
    barcode: string;
    productTitle: string;
    variantTitle: string;
    quantity: number;
    matchedBy: "sku" | "barcode";
    sourceKey: string;
  }>;
  unmatched: Array<{ line: number; key: string; keyType: "sku" | "barcode"; quantity: number }>;
  errors: Array<{ line: number; message: string }>;
};

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        current += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseLabelCsv(text: string): CsvParseResult {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const errors: CsvParseResult["errors"] = [];
  const rows: CsvRow[] = [];
  if (lines.every((line) => line.trim() === "")) {
    return { rows, errors: [{ line: 1, message: "CSV is empty" }] };
  }

  let start = 0;
  const headerCells = splitCsvLine(lines[0] ?? "").map((cell) => cell.toLowerCase());
  const skuIndex = headerCells.findIndex((cell) => cell === "sku");
  const barcodeIndex = headerCells.findIndex((cell) => cell === "barcode");
  const qtyIndex = headerCells.findIndex((cell) => cell === "quantity" || cell === "qty");
  const hasHeader = skuIndex >= 0 || barcodeIndex >= 0 || qtyIndex >= 0;
  if (hasHeader) start = 1;

  const keyIndex = skuIndex >= 0 ? skuIndex : barcodeIndex >= 0 ? barcodeIndex : 0;
  const keyType: "sku" | "barcode" = skuIndex >= 0 || !hasHeader ? (barcodeIndex >= 0 && skuIndex < 0 ? "barcode" : "sku") : "barcode";
  const quantityIndex = qtyIndex >= 0 ? qtyIndex : 1;

  if (hasHeader && skuIndex < 0 && barcodeIndex < 0) {
    errors.push({ line: 1, message: "Header must include SKU or barcode" });
  }
  if (hasHeader && qtyIndex < 0) {
    errors.push({ line: 1, message: "Header must include quantity" });
  }

  for (let i = start; i < lines.length; i += 1) {
    const raw = lines[i];
    if (!raw || raw.trim() === "") continue;
    const line = i + 1;
    const cells = splitCsvLine(raw);
    const key = (cells[keyIndex] ?? "").trim();
    const quantityRaw = (cells[quantityIndex] ?? "").trim();
    if (!key) {
      errors.push({ line, message: "Missing SKU or barcode" });
      continue;
    }
    if (!/^\d+$/.test(quantityRaw)) {
      errors.push({ line, message: `Quantity must be a whole number, got "${quantityRaw}"` });
      continue;
    }
    const quantity = Number(quantityRaw);
    if (quantity < 1) {
      errors.push({ line, message: "Quantity must be at least 1" });
      continue;
    }
    if (quantity > 500) {
      errors.push({ line, message: "Quantity cannot exceed 500 on one row" });
      continue;
    }
    rows.push({ line, key, keyType, quantity });
  }

  return { rows, errors };
}

export function matchCsvRows(rows: CsvRow[], variants: CatalogVariant[], parseErrors: CsvParseResult["errors"] = []): CsvMatchResult {
  const bySku = new Map<string, CatalogVariant[]>();
  const byBarcode = new Map<string, CatalogVariant[]>();
  for (const variant of variants) {
    const sku = variant.sku.trim().toLowerCase();
    if (sku) {
      const list = bySku.get(sku) ?? [];
      list.push(variant);
      bySku.set(sku, list);
    }
    const barcode = normalizeBarcode(variant.barcode).toLowerCase();
    if (barcode) {
      const list = byBarcode.get(barcode) ?? [];
      list.push(variant);
      byBarcode.set(barcode, list);
    }
  }

  const matched: CsvMatchResult["matched"] = [];
  const unmatched: CsvMatchResult["unmatched"] = [];
  const errors = [...parseErrors];

  for (const row of rows) {
    const key = row.key.toLowerCase();
    const skuHits = bySku.get(key) ?? [];
    const barcodeHits = byBarcode.get(key) ?? [];
    const hits = row.keyType === "barcode" ? (barcodeHits.length ? barcodeHits : skuHits) : (skuHits.length ? skuHits : barcodeHits);
    const matchedBy: "sku" | "barcode" = (row.keyType === "sku" ? skuHits.length > 0 : barcodeHits.length === 0 && skuHits.length > 0)
      ? "sku"
      : barcodeHits.length > 0
        ? "barcode"
        : "sku";

    if (hits.length === 0) {
      unmatched.push({ line: row.line, key: row.key, keyType: row.keyType, quantity: row.quantity });
      continue;
    }
    if (hits.length > 1) {
      errors.push({
        line: row.line,
        message: `${row.key} matches ${hits.length} variants. Use a unique SKU or barcode.`,
      });
      continue;
    }
    const variant = hits[0];
    matched.push({
      variantId: variant.id,
      sku: variant.sku,
      barcode: variant.barcode,
      productTitle: variant.productTitle,
      variantTitle: variant.variantTitle,
      quantity: row.quantity,
      matchedBy,
      sourceKey: row.key,
    });
  }

  return { matched, unmatched, errors };
}
