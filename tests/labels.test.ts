import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { findDuplicateBarcodes, isValidEan13, isValidUpcA, planBarcodeGeneration, resolvePrintBarcode } from "../src/lib/barcodes";
import { matchCsvRows, parseLabelCsv } from "../src/lib/csv";
import { demoVariants } from "../src/lib/demo-store";
import { barcodeLayout, renderLabelPdf } from "../src/lib/pdf";
import { getPreset, labelsPerPage } from "../src/lib/presets";
import { pageCountFor, placeLabels } from "../src/lib/sheet-layout";
import { inchesToPt } from "../src/lib/units";
import { DEFAULT_DESIGN } from "../src/lib/types";
import { currentYearMonth, managedPricingUrl, planAllows, remainingLabels, usageLabel } from "../src/lib/plans";
import {
  filenameFromContentDisposition,
  labelPdfFilename,
  pdfContentDisposition,
  resolvePdfTimestamp,
  sanitizeFilenamePart,
} from "../src/lib/pdf-filename";
import { resolveVariantImageUrl, shopifyThumbnailUrl } from "../src/lib/product-image";
import { matchesCatalogFilters, printedOnDay } from "../src/lib/catalog-filter";
import { printedBadge, printedCount, printedTodayCount, reprintConfirmMessage, reprintProductCount } from "../src/lib/print-track";
import type { CatalogVariant } from "../src/lib/types";
import { CATALOG_VARIANT_PAGE_SIZE } from "../src/lib/shopify-admin";
import { supportEmail } from "../src/lib/support";
import { isValidShopDomain, normalizeShopDomain } from "../src/lib/shopify-config";
import { verifyShopifyWebhookHmac } from "../src/lib/shopify-webhook";
import { createHmac } from "node:crypto";

describe("Avery start-offset maths", () => {
  const sheet = getPreset("avery-5160")!;

  it("places sticker 1 at the calibrated 5160 origin", () => {
    const [first] = placeLabels(1, 1, sheet);
    expect(first.xPt).toBeCloseTo(inchesToPt(0.1875), 5);
    expect(first.yPt).toBeCloseTo(inchesToPt(11 - 0.5 - 1), 5);
    expect(first.widthPt).toBeCloseTo(inchesToPt(2.625), 5);
    expect(first.heightPt).toBeCloseTo(inchesToPt(1), 5);
  });

  it("starts a partial sheet at the chosen sticker and spills onto the next page", () => {
    const placed = placeLabels(3, 29, sheet);
    expect(placed.map((item) => item.slot)).toEqual([29, 30, 1]);
    expect(placed[0].pageIndex).toBe(0);
    expect(placed[2].pageIndex).toBe(1);
    expect(placed[2].column).toBe(0);
    expect(placed[2].row).toBe(0);
    expect(pageCountFor(3, 29, sheet)).toBe(2);
  });

  it("rolls a 200-label job onto later pages from sticker 1, 15, and 30", () => {
    expect(pageCountFor(200, 1, sheet)).toBe(7);
    const from15 = placeLabels(200, 15, sheet);
    expect(from15[0].slot).toBe(15);
    expect(from15[15].slot).toBe(30);
    expect(from15[16].pageIndex).toBe(1);
    expect(from15[16].slot).toBe(1);
    expect(pageCountFor(200, 15, sheet)).toBe(8);
    const from30 = placeLabels(200, 30, sheet);
    expect(from30[0].slot).toBe(30);
    expect(from30[1].pageIndex).toBe(1);
    expect(from30[1].slot).toBe(1);
    expect(pageCountFor(200, 30, sheet)).toBe(8);
  });

  it("uses the 80-up 5167 grid", () => {
    const tiny = getPreset("avery-5167")!;
    expect(labelsPerPage(tiny)).toBe(80);
    const placed = placeLabels(2, 80, tiny);
    expect(placed[0].slot).toBe(80);
    expect(placed[1].pageIndex).toBe(1);
    expect(placed[0].xPt).toBeCloseTo(inchesToPt(0.3 + 3 * 2.05), 5);
  });
});

describe("duplicate barcode detection", () => {
  it("flags the intentional demo collision and ignores blank barcodes", () => {
    const duplicates = findDuplicateBarcodes(demoVariants());
    expect(duplicates).toHaveLength(1);
    expect(duplicates[0].barcode).toBe("012345678905");
    expect(duplicates[0].variants.map((variant) => variant.sku).sort()).toEqual(["HLS-M", "HLS-S"]);
  });

  it("does not overwrite existing barcodes unless asked", () => {
    const catalog = demoVariants();
    const target = catalog.find((variant) => variant.sku === "HLS-S")!;
    const skipped = planBarcodeGeneration(catalog, {
      variantIds: [target.id],
      format: "ean13",
      overwriteExisting: false,
    });
    expect(skipped.assigned).toHaveLength(0);
    expect(skipped.skippedExisting).toEqual([target.id]);

    const missing = catalog.find((variant) => variant.sku === "HLS-L")!;
    const generated = planBarcodeGeneration(catalog, {
      variantIds: [missing.id],
      format: "ean13",
      overwriteExisting: false,
    });
    expect(generated.assigned).toHaveLength(1);
    expect(isValidEan13(generated.assigned[0].barcode)).toBe(true);
    expect(generated.collisions.some((group) => group.barcode === generated.assigned[0].barcode)).toBe(false);
  });

  it("accepts the seeded UPC and EAN check digits", () => {
    expect(isValidUpcA("012345678905")).toBe(true);
    expect(isValidEan13("4006381333931")).toBe(true);
  });
});

describe("CSV parsing", () => {
  it("matches SKU and barcode rows and reports unmatched keys", () => {
    const parsed = parseLabelCsv("SKU,quantity\nHLS-L,2\nMISSING-SKU,1\n4006381333931,4\n");
    expect(parsed.errors).toEqual([]);
    const matched = matchCsvRows(parsed.rows, demoVariants(), parsed.errors);
    expect(matched.matched.map((row) => row.sku).sort()).toEqual(["HLS-L", "TOTE-NAT"]);
    expect(matched.unmatched).toEqual([
      { line: 3, key: "MISSING-SKU", keyType: "sku", quantity: 1 },
    ]);
  });

  it("rejects a non-numeric quantity", () => {
    const parsed = parseLabelCsv("barcode,quantity\n012345678905,two\n");
    expect(parsed.rows).toHaveLength(0);
    expect(parsed.errors[0]?.message).toMatch(/whole number/);
  });

  it("skips empty lines and rejects zero, negative, and unmatched quoted keys", () => {
    const parsed = parseLabelCsv('SKU,quantity\n\nHLS-L,2\n"Harbor Linen Shirt",1\nMISSING-SKU,1\nHLS-S,0\nHLS-M,-3\n');
    expect(parsed.rows.map((row) => row.key)).toEqual(["HLS-L", "Harbor Linen Shirt", "MISSING-SKU"]);
    expect(parsed.errors.map((error) => error.message)).toEqual([
      "Quantity must be at least 1",
      'Quantity must be a whole number, got "-3"',
    ]);
    const matched = matchCsvRows(parsed.rows, demoVariants(), parsed.errors);
    expect(matched.matched.map((row) => row.sku)).toEqual(["HLS-L"]);
    expect(matched.unmatched.map((row) => row.key)).toEqual(["Harbor Linen Shirt", "MISSING-SKU"]);
  });
});

describe("plan usage", () => {
  it("caps Free at 200 labels and leaves paid plans unlimited", () => {
    expect(remainingLabels("free", 40)).toBe(160);
    expect(remainingLabels("free", 200)).toBe(0);
    expect(remainingLabels("pro", 500)).toBeNull();
    expect(usageLabel("free", 12)).toBe("12 / 200 labels printed this month");
    expect(usageLabel("free", 413)).toBe("413 labels printed this month · Free limit 200");
  });

  it("gates Pro and Plus features and builds the Managed Pricing URL", () => {
    expect(planAllows("free", "purchaseOrders")).toBe(true);
    expect(planAllows("free", "csv")).toBe(false);
    expect(planAllows("pro", "compareAt")).toBe(true);
    expect(planAllows("pro", "customDimensions")).toBe(false);
    expect(planAllows("plus", "logo")).toBe(true);
    expect(managedPricingUrl("northline", "stamptag")).toBe(
      "https://admin.shopify.com/store/northline/charges/stamptag/pricing_plans",
    );
    expect(currentYearMonth(new Date("2026-12-24T00:00:00Z"))).toBe("2026-12");
    expect(currentYearMonth(new Date("2027-01-01T00:00:00Z"))).toBe("2027-01");
  });
});

describe("support and compliance helpers", () => {
  it("defaults the support email and accepts a configured address", () => {
    const previous = process.env.SUPPORT_EMAIL;
    delete process.env.SUPPORT_EMAIL;
    expect(supportEmail()).toBe("support@stamptag.app");
    process.env.SUPPORT_EMAIL = "help@example.com";
    expect(supportEmail()).toBe("help@example.com");
    if (previous == null) delete process.env.SUPPORT_EMAIL;
    else process.env.SUPPORT_EMAIL = previous;
  });

  it("accepts a valid Shopify webhook HMAC and rejects a bad one", () => {
    const previous = process.env.SHOPIFY_API_SECRET;
    process.env.SHOPIFY_API_SECRET = "test-secret";
    const body = '{"shop_domain":"northline-supply.myshopify.com"}';
    const hmac = createHmac("sha256", "test-secret").update(body, "utf8").digest("base64");
    expect(verifyShopifyWebhookHmac(body, hmac)).toBe(true);
    expect(verifyShopifyWebhookHmac(body, "nope")).toBe(false);
    if (previous == null) delete process.env.SHOPIFY_API_SECRET;
    else process.env.SHOPIFY_API_SECRET = previous;
  });
});

describe("PDF dimensions", () => {
  it("writes a letter page for Avery 5160 and exact roll pages for DYMO", async () => {
    const variant = demoVariants()[0];
    const sheetPdf = await renderLabelPdf({
      layout: getPreset("avery-5160")!,
      design: DEFAULT_DESIGN,
      startAt: 1,
      currency: "USD",
      items: [{ variant, quantity: 2 }],
    });
    const sheet = await PDFDocument.load(sheetPdf);
    expect(sheet.getPageCount()).toBe(1);
    expect(sheet.getPage(0).getWidth()).toBeCloseTo(612, 5);
    expect(sheet.getPage(0).getHeight()).toBeCloseTo(792, 5);

    const rollPdf = await renderLabelPdf({
      layout: getPreset("dymo-30252")!,
      design: DEFAULT_DESIGN,
      startAt: 1,
      currency: "USD",
      items: [{ variant, quantity: 2 }],
    });
    const roll = await PDFDocument.load(rollPdf);
    expect(roll.getPageCount()).toBe(2);
    expect(roll.getPage(0).getWidth()).toBeCloseTo(inchesToPt(3.5), 5);
    expect(roll.getPage(0).getHeight()).toBeCloseTo(inchesToPt(1.125), 5);
  });

  it("adds a second sheet when the start offset crosses the last sticker", async () => {
    const variant = demoVariants()[2];
    const pdf = await renderLabelPdf({
      layout: getPreset("avery-5160")!,
      design: DEFAULT_DESIGN,
      startAt: 30,
      currency: "USD",
      items: [{ variant, quantity: 2 }],
    });
    const doc = await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBe(2);
  });
});

describe("label PDF filenames", () => {
  const stamp = "2026-12-25 01-41";

  it("names a single-item batch with the barcode and local timestamp", () => {
    expect(labelPdfFilename([{ barcode: "012345678905", sku: "HLS-S" }], stamp)).toBe(
      "012345678905 (2026-12-25 01-41).pdf",
    );
  });

  it("names a multi-item batch with the first barcode and the extra variant count", () => {
    expect(
      labelPdfFilename(
        [
          { barcode: "012345678905", sku: "HLS-S" },
          { barcode: "2001234567893", sku: "CET-S-NAT" },
          { barcode: "036000291452", sku: "RWB-MOSS" },
          { barcode: "4006381333931", sku: "TOTE-NAT" },
        ],
        stamp,
      ),
    ).toBe("012345678905 +3 more (2026-12-25 01-41).pdf");
  });

  it("falls back to the SKU, then labels, when the first item has no barcode", () => {
    expect(labelPdfFilename([{ barcode: "", sku: "HLS-L" }], stamp)).toBe("HLS-L (2026-12-25 01-41).pdf");
    expect(labelPdfFilename([{ barcode: "  ", sku: "" }], stamp)).toBe("labels (2026-12-25 01-41).pdf");
  });

  it("strips unsafe filename characters and keeps spaces and parentheses", () => {
    expect(sanitizeFilenamePart('AB/12:34*?"<>| (lot)')).toBe("AB1234 (lot)");
    expect(labelPdfFilename([{ barcode: '01/23:45*?"<>|', sku: "SKU" }], stamp)).toBe(
      "012345 (2026-12-25 01-41).pdf",
    );
    const header = pdfContentDisposition("012345678905 (2026-12-25 01-41).pdf");
    expect(header).toContain('filename="012345678905 (2026-12-25 01-41).pdf"');
    expect(header).toContain("filename*=UTF-8''012345678905%20%282026-12-25%2001-41%29.pdf");
    expect(filenameFromContentDisposition(header)).toBe("012345678905 (2026-12-25 01-41).pdf");
  });

  it("uses the browser timestamp when it is valid and UTC when it is missing", () => {
    expect(resolvePdfTimestamp({ downloadedAt: stamp })).toBe(stamp);
    expect(resolvePdfTimestamp({}, new Date("2026-12-25T01:41:00Z"))).toBe("2026-12-25 01-41");
    expect(resolvePdfTimestamp({ downloadedAt: "2026-12-25 01:41" }, new Date("2026-12-25T01:41:00Z"))).toBe(
      "2026-12-25 01-41",
    );
  });
});

describe("barcode layout and missing barcodes", () => {
  it("keeps a natural module width instead of stretching bars across a wide label", () => {
    const wide = barcodeLayout("012345678905", "upca", 180);
    const narrow = barcodeLayout("012345678905", "upca", 90);
    expect(wide).not.toBeNull();
    expect(narrow).not.toBeNull();
    expect(wide!.stretched).toBe(false);
    expect(wide!.moduleWidth).toBeLessThanOrEqual(0.94);
    expect(wide!.totalWidth).toBeLessThan(180);
    expect(narrow!.moduleWidth).toBeLessThan(wide!.moduleWidth);
    expect(narrow!.totalWidth).toBeLessThanOrEqual(90.01);
  });

  it("uses the SKU as Code-128 when the barcode is missing and the toggle is on", () => {
    expect(resolvePrintBarcode({ barcode: "", sku: "HLS-L" }, DEFAULT_DESIGN)).toEqual({
      text: "HLS-L",
      format: "code128",
      fromSku: true,
    });
    expect(resolvePrintBarcode({ barcode: "", sku: "HLS-L" }, { ...DEFAULT_DESIGN, useSkuBarcode: false })).toBeNull();
  });

  it("gives sample products local thumbnails and leaves one item without an image", () => {
    const catalog = demoVariants();
    expect(catalog.find((variant) => variant.sku === "HLS-S")?.imageUrl).toBe("/demo/shirt.svg");
    expect(catalog.find((variant) => variant.sku === "HOOK-1")?.imageUrl).toBeNull();
    expect(catalog.filter((variant) => variant.imageUrl).length).toBe(catalog.length - 1);
  });

  it("prefers the variant image and requests an 80px Shopify thumbnail", () => {
    expect(
      resolveVariantImageUrl({
        variantImageUrl: "https://cdn.shopify.com/s/files/1/shirt.jpg",
        featuredImageUrl: "https://cdn.shopify.com/s/files/1/product.jpg",
      }),
    ).toBe("https://cdn.shopify.com/s/files/1/shirt.jpg?width=80&height=80");
    expect(
      resolveVariantImageUrl({
        featuredMediaUrl: "https://cdn.shopify.com/s/files/1/media.jpg",
        featuredImageUrl: "https://cdn.shopify.com/s/files/1/product.jpg",
      }),
    ).toBe("https://cdn.shopify.com/s/files/1/media.jpg?width=80&height=80");
    expect(shopifyThumbnailUrl("/demo/shirt.svg")).toBe("/demo/shirt.svg");
  });

  it("normalizes pasted Shopify store URLs to a myshopify domain", () => {
    expect(normalizeShopDomain("Northline-Supply.myshopify.com")).toBe("northline-supply.myshopify.com");
    expect(normalizeShopDomain("https://northline-supply.myshopify.com/admin")).toBe("northline-supply.myshopify.com");
    expect(normalizeShopDomain("https://admin.shopify.com/store/northline-supply/apps")).toBe(
      "northline-supply.myshopify.com",
    );
    expect(normalizeShopDomain("northline-supply")).toBe("northline-supply.myshopify.com");
    expect(isValidShopDomain(normalizeShopDomain("https://admin.shopify.com/store/northline-supply"))).toBe(true);
  });

  it("loads Shopify variants in pages small enough for the Admin API cost limit", () => {
    expect(CATALOG_VARIANT_PAGE_SIZE).toBeLessThanOrEqual(25);
  });

  it("starts a new Avery sheet on sticker 1 at the top-left", () => {
    const sheet = getPreset("avery-5160")!;
    const [first] = placeLabels(1, 1, sheet);
    expect(first.slot).toBe(1);
    expect(first.column).toBe(0);
    expect(first.row).toBe(0);
    expect(DEFAULT_DESIGN.showOutline).toBe(false);
    expect(DEFAULT_DESIGN.useSkuBarcode).toBe(true);
  });
});

describe("printed label tracking", () => {
  const printed = {
    "gid://variant/1": { labelsPrinted: 4, lastPrintedAt: "2026-12-27T10:00:00.000Z" },
  };

  it("counts only queued products that already have printed labels", () => {
    expect(printedCount(printed, "gid://variant/1")).toBe(4);
    expect(printedCount(printed, "gid://variant/2")).toBe(0);
    expect(reprintProductCount({ "gid://variant/1": 2, "gid://variant/2": 1, "gid://variant/3": 0 }, printed)).toBe(1);
  });

  it("labels a product that has never been printed", () => {
    expect(printedBadge(undefined)).toBe("Not printed");
    expect(printedBadge(printed["gid://variant/1"])).toContain("Printed 4");
  });

  it("asks Print again when a reprint is intentional", () => {
    expect(reprintConfirmMessage(1)).toBe(
      "Print again? 1 product in this job already has printed labels. Continue if you want to print them again.",
    );
    expect(reprintConfirmMessage(2)).toContain("Print again?");
  });
});

describe("catalog filters", () => {
  const variant = (overrides: Partial<CatalogVariant> = {}): CatalogVariant => ({
    id: "gid://variant/1",
    productId: "gid://product/1",
    productTitle: "Harbor Linen Shirt",
    variantTitle: "Small",
    sku: "HLS-S",
    barcode: "012345678905",
    price: "68.00",
    compareAtPrice: null,
    inventoryQuantity: 4,
    collectionIds: ["col-apparel"],
    imageUrl: null,
    ...overrides,
  });
  const printedAt = new Date(2026, 11, 27, 15, 0, 0);
  const printed = {
    "gid://variant/1": { labelsPrinted: 2, lastPrintedAt: printedAt.toISOString() },
  };
  const day = new Date(2026, 11, 27, 18, 0, 0);

  it("combines print, stock, and barcode filters", () => {
    const filters = {
      query: "",
      collectionId: "all",
      print: "printed" as const,
      stock: "in-stock" as const,
      barcode: "has-barcode" as const,
      job: "all" as const,
    };
    expect(matchesCatalogFilters(variant(), filters, printed, {}, day)).toBe(true);
    expect(matchesCatalogFilters(variant({ inventoryQuantity: 0 }), filters, printed, {}, day)).toBe(false);
    expect(matchesCatalogFilters(variant({ id: "gid://variant/2" }), filters, printed, {}, day)).toBe(false);
  });

  it("keeps only products printed on the chosen day", () => {
    expect(printedOnDay(printed["gid://variant/1"], day)).toBe(true);
    expect(printedTodayCount(printed, day)).toBe(1);
    expect(
      matchesCatalogFilters(
        variant(),
        { query: "", collectionId: "all", print: "printed-today", stock: "all", barcode: "all", job: "all" },
        printed,
        {},
        new Date(2026, 11, 28, 18, 0, 0),
      ),
    ).toBe(false);
  });
});
