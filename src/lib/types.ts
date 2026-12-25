export type BarcodeFormat = "code128" | "ean13" | "upca";
export type Unit = "in" | "mm";
export type PlanId = "free" | "pro" | "plus";

export type LabelDesign = {
  showTitle: boolean;
  showVariant: boolean;
  showSku: boolean;
  showPrice: boolean;
  showCompareAt: boolean;
  showBarcode: boolean;
  showBarcodeText: boolean;
  showOutline: boolean;
  useSkuBarcode: boolean;
  fontSize: number;
  barcodeFormat: BarcodeFormat;
};

export type SheetLayout = {
  kind: "sheet" | "roll";
  pageWidthIn: number;
  pageHeightIn: number;
  labelWidthIn: number;
  labelHeightIn: number;
  columns: number;
  rows: number;
  marginTopIn: number;
  marginLeftIn: number;
  pitchXIn: number;
  pitchYIn: number;
};

export type LabelPreset = SheetLayout & {
  id: string;
  name: string;
  group: "avery" | "thermal" | "custom";
  description: string;
};

export type CatalogVariant = {
  id: string;
  productId: string;
  productTitle: string;
  variantTitle: string;
  sku: string;
  barcode: string;
  price: string;
  compareAtPrice: string | null;
  inventoryQuantity: number;
  collectionIds: string[];
  imageUrl: string | null;
};

export type PurchaseOrderSummary = {
  id: string;
  name: string;
  status: string;
  supplierName: string;
  kind: "purchase_order" | "transfer";
  lineCount: number;
};

export type PurchaseOrderLine = {
  variantId: string;
  quantity: number;
  title: string;
  variantTitle: string;
  sku: string;
};

export const DEFAULT_DESIGN: LabelDesign = {
  showTitle: true,
  showVariant: true,
  showSku: true,
  showPrice: true,
  showCompareAt: true,
  showBarcode: true,
  showBarcodeText: true,
  showOutline: false,
  useSkuBarcode: true,
  fontSize: 8,
  barcodeFormat: "code128",
};
