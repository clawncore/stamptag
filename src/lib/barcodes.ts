import type { BarcodeFormat, CatalogVariant } from "./types";

export type DuplicateGroup = {
  barcode: string;
  variants: Array<Pick<CatalogVariant, "id" | "productTitle" | "variantTitle" | "sku">>;
};

export function normalizeBarcode(value: string | null | undefined): string {
  return (value ?? "").trim();
}

export function eanCheckDigit(digitsWithoutCheck: string): string {
  if (!/^\d+$/.test(digitsWithoutCheck)) {
    throw new Error("EAN digits must be numeric");
  }
  let sum = 0;
  const reversed = digitsWithoutCheck.split("").reverse();
  for (let i = 0; i < reversed.length; i += 1) {
    const n = Number(reversed[i]);
    sum += i % 2 === 0 ? n * 3 : n;
  }
  return String((10 - (sum % 10)) % 10);
}

export function isValidEan13(value: string): boolean {
  if (!/^\d{13}$/.test(value)) return false;
  return eanCheckDigit(value.slice(0, 12)) === value[12];
}

export function isValidUpcA(value: string): boolean {
  if (!/^\d{12}$/.test(value)) return false;
  return eanCheckDigit(value.slice(0, 11)) === value[11];
}

export function detectFormat(barcode: string): BarcodeFormat {
  if (isValidEan13(barcode)) return "ean13";
  if (isValidUpcA(barcode)) return "upca";
  return "code128";
}

export function resolvePrintBarcode(
  variant: { barcode?: string | null; sku?: string | null },
  design: { barcodeFormat: BarcodeFormat; useSkuBarcode?: boolean },
): { text: string; format: BarcodeFormat; fromSku: boolean } | null {
  const barcode = normalizeBarcode(variant.barcode);
  if (barcode) return { text: barcode, format: design.barcodeFormat, fromSku: false };
  if (design.useSkuBarcode === false) return null;
  const sku = (variant.sku ?? "").trim();
  if (sku && formatCompatible(sku, "code128")) return { text: sku, format: "code128", fromSku: true };
  return null;
}

export function formatCompatible(barcode: string, format: BarcodeFormat): boolean {
  if (format === "ean13") return isValidEan13(barcode) || isValidUpcA(barcode);
  if (format === "upca") return isValidUpcA(barcode) || (isValidEan13(barcode) && barcode.startsWith("0"));
  return barcode.length > 0 && barcode.length <= 48;
}

export function toEan13(barcode: string): string | null {
  if (isValidEan13(barcode)) return barcode;
  if (isValidUpcA(barcode)) return `0${barcode}`;
  return null;
}

export function toUpcA(barcode: string): string | null {
  if (isValidUpcA(barcode)) return barcode;
  if (isValidEan13(barcode) && barcode.startsWith("0")) return barcode.slice(1);
  return null;
}

export function findDuplicateBarcodes(variants: CatalogVariant[]): DuplicateGroup[] {
  const groups = new Map<string, DuplicateGroup["variants"]>();
  for (const variant of variants) {
    const barcode = normalizeBarcode(variant.barcode);
    if (!barcode) continue;
    const list = groups.get(barcode) ?? [];
    list.push({
      id: variant.id,
      productTitle: variant.productTitle,
      variantTitle: variant.variantTitle,
      sku: variant.sku,
    });
    groups.set(barcode, list);
  }
  return [...groups.entries()]
    .filter(([, list]) => list.length > 1)
    .map(([barcode, list]) => ({ barcode, variants: list }))
    .sort((a, b) => a.barcode.localeCompare(b.barcode));
}

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function generateCode128(sku: string, variantId: string, taken: Set<string>): string {
  const base = (sku || variantId).replace(/[^A-Za-z0-9._-]/g, "").slice(0, 32) || "ITEM";
  let candidate = base;
  let n = 1;
  while (taken.has(candidate)) {
    candidate = `${base}-${n}`;
    n += 1;
  }
  return candidate;
}

export function generateEan13(variantId: string, taken: Set<string>): string {
  let salt = 0;
  while (salt < 10000) {
    const seed = hashSeed(`${variantId}:${salt}`);
    const body = `200${String(seed % 1_000_000_000).padStart(9, "0")}`.slice(0, 12);
    const code = `${body}${eanCheckDigit(body)}`;
    if (!taken.has(code) && !taken.has(code.slice(1))) return code;
    salt += 1;
  }
  throw new Error("Could not allocate a unique EAN-13 barcode");
}

export function generateUpcA(variantId: string, taken: Set<string>): string {
  let salt = 0;
  while (salt < 10000) {
    const seed = hashSeed(`upc:${variantId}:${salt}`);
    const body = `04${String(seed % 100_000_000).padStart(9, "0")}`.slice(0, 11);
    const code = `${body}${eanCheckDigit(body)}`;
    if (!taken.has(code) && !taken.has(`0${code}`)) return code;
    salt += 1;
  }
  throw new Error("Could not allocate a unique UPC-A barcode");
}

export type GenerateRequest = {
  variantIds: string[];
  format: BarcodeFormat;
  overwriteExisting: boolean;
};

export type GenerateResult = {
  assigned: Array<{ variantId: string; barcode: string; previous: string }>;
  skippedExisting: string[];
  collisions: DuplicateGroup[];
};

export function planBarcodeGeneration(
  variants: CatalogVariant[],
  request: GenerateRequest,
): GenerateResult {
  const byId = new Map(variants.map((variant) => [variant.id, variant]));
  const taken = new Set(
    variants.map((variant) => normalizeBarcode(variant.barcode)).filter(Boolean),
  );
  const assigned: GenerateResult["assigned"] = [];
  const skippedExisting: string[] = [];
  const next = variants.map((variant) => ({ ...variant }));

  for (const variantId of request.variantIds) {
    const variant = byId.get(variantId);
    if (!variant) continue;
    const current = normalizeBarcode(variant.barcode);
    if (current && !request.overwriteExisting) {
      skippedExisting.push(variantId);
      continue;
    }
    if (current) taken.delete(current);
    let barcode: string;
    if (request.format === "ean13") barcode = generateEan13(variantId, taken);
    else if (request.format === "upca") barcode = generateUpcA(variantId, taken);
    else barcode = generateCode128(variant.sku, variantId, taken);
    taken.add(barcode);
    assigned.push({ variantId, barcode, previous: current });
    const target = next.find((item) => item.id === variantId);
    if (target) target.barcode = barcode;
  }

  return {
    assigned,
    skippedExisting,
    collisions: findDuplicateBarcodes(next),
  };
}
