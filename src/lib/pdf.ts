import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import bwipjs from "bwip-js";
import type { BarcodeFormat, CatalogVariant, LabelDesign, SheetLayout } from "./types";
import { formatCompatible, resolvePrintBarcode, toEan13, toUpcA } from "./barcodes";
import { placeLabels } from "./sheet-layout";
import { inchesToPt } from "./units";

export type PrintItem = {
  variant: CatalogVariant;
  quantity: number;
};

export type PrintRequest = {
  layout: SheetLayout;
  design: LabelDesign;
  startAt: number;
  currency: string;
  items: PrintItem[];
  logo?: { bytes: Uint8Array; mime: string } | null;
};

const MAX_LABELS = 2000;

export function expandPrintItems(items: PrintItem[]): CatalogVariant[] {
  const labels: CatalogVariant[] = [];
  for (const item of items) {
    const quantity = Math.floor(item.quantity);
    if (quantity <= 0) continue;
    for (let i = 0; i < quantity; i += 1) labels.push(item.variant);
  }
  return labels;
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    current = word;
    if (lines.length === maxLines) break;
  }
  if (current && lines.length < maxLines) lines.push(current);
  if (lines.length === maxLines && words.length > 0) {
    const last = lines[maxLines - 1];
    if (font.widthOfTextAtSize(last, size) > maxWidth || text.length > lines.join(" ").length) {
      let trimmed = last;
      while (trimmed.length > 1 && font.widthOfTextAtSize(`${trimmed}…`, size) > maxWidth) {
        trimmed = trimmed.slice(0, -1);
      }
      lines[maxLines - 1] = `${trimmed}…`;
    }
  }
  return lines;
}

function money(amount: string, currency: string): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) return amount;
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value);
  } catch {
    return `$${value.toFixed(2)}`;
  }
}

function barcodePayload(barcode: string, format: BarcodeFormat): { bcid: string; text: string } | null {
  if (!barcode) return null;
  if (format === "ean13") {
    const text = toEan13(barcode);
    return text ? { bcid: "ean13", text } : null;
  }
  if (format === "upca") {
    const text = toUpcA(barcode);
    return text ? { bcid: "upca", text } : null;
  }
  if (!formatCompatible(barcode, "code128")) return null;
  return { bcid: "code128", text: barcode };
}

const NATURAL_MODULE_PT = 0.94;

function quietModules(bcid: string): { left: number; right: number } {
  if (bcid === "ean13") return { left: 11, right: 7 };
  if (bcid === "upca") return { left: 9, right: 9 };
  return { left: 10, right: 10 };
}

export function barcodeLayout(barcode: string, format: BarcodeFormat, maxWidth: number) {
  const payload = barcodePayload(barcode, format);
  if (!payload || maxWidth <= 0) return null;
  const raw = bwipjs.raw({ bcid: payload.bcid, text: payload.text, includetext: false });
  const symbol = raw[0];
  if (!symbol || !("sbs" in symbol) || !symbol.sbs.length) return null;
  const bars = symbol.sbs;
  const modules = bars.reduce((sum, value) => sum + value, 0);
  const quiet = quietModules(payload.bcid);
  const totalModules = modules + quiet.left + quiet.right;
  const fitModule = maxWidth / totalModules;
  const moduleWidth = Math.min(NATURAL_MODULE_PT, fitModule);
  if (!(moduleWidth > 0)) return null;
  return {
    bars,
    moduleWidth,
    symbolWidth: modules * moduleWidth,
    quietLeft: quiet.left * moduleWidth,
    totalWidth: totalModules * moduleWidth,
    stretched: moduleWidth > NATURAL_MODULE_PT + 0.001,
  };
}

function drawBarcode(
  page: PDFPage,
  barcode: string,
  format: BarcodeFormat,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const layout = barcodeLayout(barcode, format, width);
  if (!layout || height <= 0) return null;
  const origin = x + Math.max(0, (width - layout.totalWidth) / 2) + layout.quietLeft;
  let cursor = origin;
  layout.bars.forEach((moduleCount, index) => {
    const barWidth = moduleCount * layout.moduleWidth;
    if (index % 2 === 0) {
      page.drawRectangle({
        x: cursor,
        y,
        width: barWidth,
        height,
        color: rgb(0, 0, 0),
      });
    }
    cursor += barWidth;
  });
  return layout;
}

function drawLabel(
  page: PDFPage,
  variant: CatalogVariant,
  design: LabelDesign,
  currency: string,
  x: number,
  y: number,
  width: number,
  height: number,
  font: PDFFont,
  fontBold: PDFFont,
) {
  if (design.showOutline) {
    page.drawRectangle({
      x: x + 0.4,
      y: y + 0.4,
      width: Math.max(1, width - 0.8),
      height: Math.max(1, height - 0.8),
      borderColor: rgb(0.72, 0.74, 0.76),
      borderWidth: 0.4,
    });
  }

  const padX = Math.min(7, Math.max(4.5, width * 0.04));
  const padY = Math.min(4.5, Math.max(3, height * 0.045));
  const innerX = x + padX;
  const innerW = Math.max(8, width - padX * 2);
  const compact = height < 52;
  const printed = design.showBarcode ? resolvePrintBarcode(variant, design) : null;
  const showDigits = Boolean(printed && design.showBarcodeText && !compact);
  const digitSize = compact ? 4.5 : 5.5;
  const barcodeGap = compact ? 1.2 : 2.2;
  const digitGap = showDigits ? 1.6 : 0;
  const lineGap = compact ? 0.8 : 1.1;
  const base = Math.max(compact ? 5 : 6.5, Math.min(design.fontSize, height * (compact ? 0.18 : 0.12)));
  const small = Math.max(4.5, base - 1.15);
  const showVariant = !compact && design.showVariant && Boolean(variant.variantTitle) && variant.variantTitle !== "Default Title";
  const showSku = !compact && design.showSku && Boolean(variant.sku);
  const showPriceRow = design.showPrice || (design.showCompareAt && Boolean(variant.compareAtPrice));
  let textHeight = 0;
  if (design.showTitle) textHeight += base + lineGap;
  if (showVariant) textHeight += small + lineGap;
  if (showSku) textHeight += small + lineGap;
  if (showPriceRow) textHeight += base + lineGap;
  const barcodeMin = design.showBarcode ? (compact ? 10 : 14) : 0;
  const digitBlock = showDigits ? digitSize + digitGap : 0;
  const availableForBars = height - padY * 2 - textHeight - digitBlock - (design.showBarcode ? barcodeGap : 0);
  const barCap = compact ? 14 : 18;
  const barHeight = design.showBarcode ? Math.max(8, Math.min(barCap, availableForBars > 0 ? availableForBars : barcodeMin)) : 0;
  const barcodeBand = design.showBarcode ? barHeight + digitBlock : 0;
  const textFloor = y + padY + barcodeBand + (barcodeBand > 0 ? barcodeGap : 0);
  let cursorTop = y + height - padY;
  const textWidth = compact && barcodeBand > 0 ? innerW * 0.52 : innerW;

  const drawLine = (text: string, size: number, bold: boolean, strike = false) => {
    const used = bold ? fontBold : font;
    const lines = wrapText(text, used, size, textWidth, compact || height < 80 ? 1 : size >= base ? 2 : 1);
    for (const line of lines) {
      cursorTop -= size + lineGap;
      if (cursorTop < textFloor) return;
      page.drawText(line, {
        x: innerX,
        y: cursorTop,
        size,
        font: used,
        color: rgb(0.08, 0.08, 0.08),
      });
      if (strike) {
        const textWidth = used.widthOfTextAtSize(line, size);
        page.drawLine({
          start: { x: innerX, y: cursorTop + size * 0.35 },
          end: { x: innerX + textWidth, y: cursorTop + size * 0.35 },
          thickness: 0.6,
          color: rgb(0.25, 0.25, 0.25),
        });
      }
    }
  };

  if (design.showTitle) drawLine(variant.productTitle, base, true);
  if (showVariant) drawLine(variant.variantTitle, small, false);
  if (showSku) drawLine(`SKU ${variant.sku}`, small, false);

  if (design.showPrice || design.showCompareAt) {
    const priceSize = base;
    let priceX = innerX;
    if (design.showCompareAt && variant.compareAtPrice && cursorTop - priceSize >= y + padY) {
      const compare = money(variant.compareAtPrice, currency);
      page.drawText(compare, {
        x: priceX,
        y: cursorTop - priceSize,
        size: small,
        font,
        color: rgb(0.35, 0.35, 0.35),
      });
      const compareWidth = font.widthOfTextAtSize(compare, small);
      page.drawLine({
        start: { x: priceX, y: cursorTop - priceSize + small * 0.35 },
        end: { x: priceX + compareWidth, y: cursorTop - priceSize + small * 0.35 },
        thickness: 0.7,
        color: rgb(0.35, 0.35, 0.35),
      });
      priceX += compareWidth + 4;
    }
    if (design.showPrice && cursorTop - priceSize >= y + padY) {
      page.drawText(money(variant.price, currency), {
        x: priceX,
        y: cursorTop - priceSize,
        size: priceSize,
        font: fontBold,
        color: rgb(0.05, 0.05, 0.05),
      });
    }
    cursorTop -= priceSize + 2;
  }

  if (design.showBarcode && barcodeBand > 0) {
    const barcodeX = compact ? innerX + textWidth + 3 : innerX;
    const barcodeW = compact ? Math.max(12, innerW - textWidth - 3) : innerW;
    const digitY = y + padY;
    const barcodeBottom = digitY + (showDigits ? digitSize + digitGap : 0);
    const barcodeHeight = Math.max(8, barHeight);
    if (printed) {
      const drawn = drawBarcode(page, printed.text, printed.format, barcodeX, barcodeBottom, barcodeW, barcodeHeight);
      if (drawn && showDigits) {
        const label = printed.text;
        const labelWidth = font.widthOfTextAtSize(label, digitSize);
        page.drawText(label, {
          x: innerX + Math.max(0, (innerW - labelWidth) / 2),
          y: digitY,
          size: digitSize,
          font,
          color: rgb(0.12, 0.12, 0.12),
        });
      }
    } else if (!compact) {
      const note = "No barcode";
      const noteWidth = font.widthOfTextAtSize(note, small);
      page.drawText(note, {
        x: innerX + Math.max(0, (innerW - noteWidth) / 2),
        y: barcodeBottom + Math.max(2, barcodeHeight / 2 - small / 2),
        size: small,
        font,
        color: rgb(0.45, 0.45, 0.45),
      });
    }
  }
}

export async function renderLabelPdf(request: PrintRequest): Promise<Uint8Array> {
  const labels = expandPrintItems(request.items);
  if (labels.length === 0) {
    throw new Error("Set at least one quantity above 0 before printing.");
  }
  if (labels.length > MAX_LABELS) {
    throw new Error(`A single job can print at most ${MAX_LABELS} labels.`);
  }

  const pdf = await PDFDocument.create();
  pdf.setTitle("Barcode labels");
  pdf.setProducer("StampTag");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let logoImage = null;
  if (request.logo?.bytes?.length) {
    logoImage =
      request.logo.mime === "image/png"
        ? await pdf.embedPng(request.logo.bytes)
        : await pdf.embedJpg(request.logo.bytes);
  }
  const pageWidth = inchesToPt(request.layout.pageWidthIn);
  const pageHeight = inchesToPt(request.layout.pageHeightIn);
  const placed = placeLabels(labels.length, request.startAt, request.layout);
  const pages: PDFPage[] = [];

  for (let i = 0; i < labels.length; i += 1) {
    const slot = placed[i];
    while (pages.length <= slot.pageIndex) {
      pages.push(pdf.addPage([pageWidth, pageHeight]));
    }
    drawLabel(
      pages[slot.pageIndex],
      labels[i],
      request.design,
      request.currency,
      slot.xPt,
      slot.yPt,
      slot.widthPt,
      slot.heightPt,
      font,
      fontBold,
    );
    if (logoImage) {
      const logoHeight = Math.min(slot.heightPt * 0.22, 14);
      const logoWidth = (logoImage.width / logoImage.height) * logoHeight;
      pages[slot.pageIndex].drawImage(logoImage, {
        x: slot.xPt + slot.widthPt - logoWidth - 3,
        y: slot.yPt + slot.heightPt - logoHeight - 3,
        width: logoWidth,
        height: logoHeight,
      });
    }
  }

  return pdf.save();
}

export async function renderBarcodePng(text: string, format: BarcodeFormat): Promise<Buffer> {
  const payload = barcodePayload(text, format) ?? { bcid: "code128", text: text || "0" };
  return bwipjs.toBuffer({
    bcid: payload.bcid,
    text: payload.text,
    scale: 3,
    height: 12,
    includetext: false,
    backgroundcolor: "FFFFFF",
  });
}
