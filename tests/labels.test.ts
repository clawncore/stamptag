import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { findDuplicateBarcodes, isValidEan13, isValidUpcA, planBarcodeGeneration } from "../src/lib/barcodes";
import { matchCsvRows, parseLabelCsv } from "../src/lib/csv";
import { demoVariants } from "../src/lib/demo-store";
import { renderLabelPdf } from "../src/lib/pdf";
import { getPreset, labelsPerPage } from "../src/lib/presets";
import { pageCountFor, placeLabels } from "../src/lib/sheet-layout";
import { inchesToPt } from "../src/lib/units";
import { DEFAULT_DESIGN } from "../src/lib/types";
import { currentYearMonth, managedPricingUrl, planAllows, remainingLabels, usageLabel } from "../src/lib/plans";
import { supportEmail } from "../src/lib/support";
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
});

describe("plan usage", () => {
  it("caps Free at 200 labels and leaves paid plans unlimited", () => {
    expect(remainingLabels("free", 40)).toBe(160);
    expect(remainingLabels("free", 200)).toBe(0);
    expect(remainingLabels("pro", 500)).toBeNull();
    expect(usageLabel("free", 12)).toBe("12 / 200 labels printed this month");
  });

  it("gates Pro and Plus features and builds the Managed Pricing URL", () => {
    expect(planAllows("free", "purchaseOrders")).toBe(true);
    expect(planAllows("free", "csv")).toBe(false);
    expect(planAllows("pro", "compareAt")).toBe(true);
    expect(planAllows("pro", "customDimensions")).toBe(false);
    expect(planAllows("plus", "logo")).toBe(true);
    expect(managedPricingUrl("northline", "stocktag")).toBe(
      "https://admin.shopify.com/store/northline/charges/stocktag/pricing_plans",
    );
    expect(currentYearMonth(new Date("2026-12-24T00:00:00Z"))).toBe("2026-12");
    expect(currentYearMonth(new Date("2027-01-01T00:00:00Z"))).toBe("2027-01");
  });
});

describe("support and compliance helpers", () => {
  it("defaults the support email and accepts a configured address", () => {
    const previous = process.env.SUPPORT_EMAIL;
    delete process.env.SUPPORT_EMAIL;
    expect(supportEmail()).toBe("support@stocktag.app");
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
