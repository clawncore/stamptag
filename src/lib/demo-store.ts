import type { CatalogVariant, PurchaseOrderLine, PurchaseOrderSummary } from "./types";

export const DEMO_SHOP = {
  id: "demo-shop",
  domain: "northline-supply.myshopify.com",
  name: "Northline Supply",
  currency: "USD",
};

export const DEMO_COLLECTIONS = [
  { id: "col-apparel", title: "Apparel" },
  { id: "col-home", title: "Home" },
  { id: "col-gifts", title: "Gifts" },
];

type SeedVariant = Omit<CatalogVariant, "collectionIds"> & { collections: string[] };

const DEMO_IMAGES: Record<string, string> = {
  "p-shirt": "/demo/shirt.svg",
  "p-tee": "/demo/tee.svg",
  "p-beanie": "/demo/beanie.svg",
  "p-tote": "/demo/tote.svg",
  "p-mug": "/demo/mug.svg",
  "p-notebook": "/demo/notebook.svg",
  "p-apron": "/demo/apron.svg",
  "p-bottle": "/demo/bottle.svg",
  "p-socks": "/demo/socks.svg",
  "p-board": "/demo/board.svg",
};

const seeds: SeedVariant[] = [
  v("p-shirt", "Harbor Linen Shirt", "Small", "HLS-S", "012345678905", "68.00", "78.00", 14, ["col-apparel"]),
  v("p-shirt", "Harbor Linen Shirt", "Medium", "HLS-M", "012345678905", "68.00", "78.00", 9, ["col-apparel"]),
  v("p-shirt", "Harbor Linen Shirt", "Large", "HLS-L", "", "68.00", "78.00", 6, ["col-apparel"]),
  v("p-tee", "Cedar Everyday Tee", "Small / Natural", "CET-S-NAT", "2001234567893", "32.00", null, 22, ["col-apparel"]),
  v("p-tee", "Cedar Everyday Tee", "Medium / Natural", "CET-M-NAT", "", "32.00", null, 18, ["col-apparel"]),
  v("p-tee", "Cedar Everyday Tee", "Large / Ink", "CET-L-INK", "2001234567909", "32.00", "36.00", 11, ["col-apparel"]),
  v("p-beanie", "Ridge Wool Beanie", "One size / Moss", "RWB-MOSS", "036000291452", "28.00", null, 30, ["col-apparel", "col-gifts"]),
  v("p-beanie", "Ridge Wool Beanie", "One size / Charcoal", "RWB-CHAR", "", "28.00", null, 16, ["col-apparel", "col-gifts"]),
  v("p-tote", "Market Tote", "Natural", "TOTE-NAT", "4006381333931", "24.00", null, 40, ["col-gifts"]),
  v("p-tote", "Market Tote", "Ink", "TOTE-INK", "", "24.00", null, 12, ["col-gifts"]),
  v("p-mug", "Stoneware Mug", "12 oz / Sand", "MUG-12-SAND", "012345000065", "22.00", "26.00", 25, ["col-home", "col-gifts"]),
  v("p-mug", "Stoneware Mug", "12 oz / Slate", "MUG-12-SLATE", "", "22.00", "26.00", 8, ["col-home", "col-gifts"]),
  v("p-notebook", "Field Notebook", "A5 / Dot", "NB-A5-DOT", "9780201379624", "16.00", null, 50, ["col-home", "col-gifts"]),
  v("p-apron", "Canvas Apron", "Regular / Olive", "APR-OLIVE", "", "48.00", null, 7, ["col-home"]),
  v("p-bottle", "Trail Bottle", "24 oz / Steel", "BTL-24-ST", "0885909950805", "34.00", "39.00", 19, ["col-gifts"]),
  v("p-socks", "Merino Socks", "M / 2-pack", "SOCK-M-2", "", "18.00", null, 33, ["col-apparel"]),
  v("p-socks", "Merino Socks", "L / 2-pack", "SOCK-L-2", "012345000089", "18.00", null, 21, ["col-apparel"]),
  v("p-board", "Oak Cutting Board", "Medium", "BOARD-M", "", "54.00", "64.00", 5, ["col-home"]),
  v("p-hook", "Brass Key Hook", "Single", "HOOK-1", "HOOK-1", "14.00", null, 28, ["col-home", "col-gifts"]),
];

function v(
  productId: string,
  productTitle: string,
  variantTitle: string,
  sku: string,
  barcode: string,
  price: string,
  compareAtPrice: string | null,
  inventoryQuantity: number,
  collections: string[],
): SeedVariant {
  return {
    id: `var-${sku.toLowerCase()}`,
    productId,
    productTitle,
    variantTitle,
    sku,
    barcode,
    price,
    compareAtPrice,
    inventoryQuantity,
    collections,
    imageUrl: DEMO_IMAGES[productId] ?? null,
  };
}

export function demoVariants(): CatalogVariant[] {
  return seeds.map(({ collections, ...variant }) => ({
    ...variant,
    collectionIds: collections,
  }));
}

export const DEMO_PURCHASE_ORDERS: Array<PurchaseOrderSummary & { lines: PurchaseOrderLine[] }> = [
  {
    id: "po-1042",
    name: "PO-1042",
    status: "Ordered",
    supplierName: "Northwind Textiles",
    kind: "purchase_order",
    lineCount: 4,
    lines: [
      line("HLS-S", 12),
      line("HLS-M", 18),
      line("HLS-L", 10),
      line("CET-M-NAT", 24),
    ],
  },
  {
    id: "po-1048",
    name: "PO-1048",
    status: "Partial",
    supplierName: "Kiln & Clay",
    kind: "purchase_order",
    lineCount: 3,
    lines: [line("MUG-12-SAND", 16), line("MUG-12-SLATE", 12), line("BOARD-M", 6)],
  },
];

export const DEMO_TRANSFERS: Array<PurchaseOrderSummary & { lines: PurchaseOrderLine[] }> = [
  {
    id: "tr-19",
    name: "Transfer T-19",
    status: "In transit",
    supplierName: "Warehouse → Front counter",
    kind: "transfer",
    lineCount: 3,
    lines: [line("TOTE-NAT", 8), line("RWB-MOSS", 6), line("NB-A5-DOT", 10)],
  },
];

function line(sku: string, quantity: number): PurchaseOrderLine {
  const variant = seeds.find((item) => item.sku === sku);
  if (!variant) throw new Error(`Missing demo SKU ${sku}`);
  return {
    variantId: variant.id,
    quantity,
    title: variant.productTitle,
    variantTitle: variant.variantTitle,
    sku: variant.sku,
  };
}

export function applyBarcodeOverrides(
  variants: CatalogVariant[],
  overrides: Array<{ variantId: string; barcode: string }>,
): CatalogVariant[] {
  if (overrides.length === 0) return variants;
  const map = new Map(overrides.map((row) => [row.variantId, row.barcode]));
  return variants.map((variant) =>
    map.has(variant.id) ? { ...variant, barcode: map.get(variant.id) ?? variant.barcode } : variant,
  );
}
