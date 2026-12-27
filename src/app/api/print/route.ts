import { customLayout, getPreset } from "@/lib/presets";
import { renderLabelPdf, expandPrintItems } from "@/lib/pdf";
import { badRequest, json } from "@/lib/http";
import { requireStoreAccess } from "@/lib/guard";
import { addPrinted, addUsage, featureAllowed, loadCatalog, usageFor } from "@/lib/shop-context";
import { PLANS, remainingLabels, usageLabel } from "@/lib/plans";
import { prisma } from "@/lib/db";
import { labelPdfFilename, pdfContentDisposition, resolvePdfTimestamp } from "@/lib/pdf-filename";
import { DEFAULT_DESIGN, type LabelDesign, type Unit } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PrintBody = {
  presetId?: string;
  custom?: {
    unit: Unit;
    labelWidth: number;
    labelHeight: number;
    marginTop: number;
    marginLeft: number;
    columns: number;
    rows: number;
    gapX: number;
    gapY: number;
  };
  design?: Partial<LabelDesign>;
  startAt?: number;
  quantities?: Record<string, number>;
  downloadedAt?: string;
  timezoneOffsetMinutes?: number;
};

export async function POST(request: Request) {
  const access = await requireStoreAccess(request, { write: true, rate: { bucket: "print", limit: 10 } });
  if ("error" in access) return access.error;
  const context = access.context;
  const body = (await request.json().catch(() => null)) as PrintBody | null;
  if (!body?.quantities) return badRequest("Choose quantities to print");
  const catalog = await loadCatalog(context);
  const byId = new Map(catalog.map((variant) => [variant.id, variant]));
  const items = Object.entries(body.quantities).flatMap(([variantId, quantity]) => {
    const variant = byId.get(variantId);
    const count = Math.floor(Number(quantity));
    if (!variant || !Number.isFinite(count) || count <= 0) return [];
    if (count > 500) return [];
    return [{ variant, quantity: count }];
  });
  const labels = expandPrintItems(items);
  if (labels.length === 0) return badRequest("Set at least one quantity above 0 before printing.");
  if (labels.length > 2000) return badRequest("A single job can print at most 2000 labels.");

  const usage = await usageFor(context.shopId);
  const remaining = remainingLabels(context.plan, usage.labelsPrinted);
  if (remaining != null && labels.length > remaining) {
    return json(
      {
        error: `${usageLabel(context.plan, usage.labelsPrinted)}. This job needs ${labels.length} more, and ${remaining} remain. Upgrade to keep printing.`,
        remaining,
        upgrade: true,
        usage: usageLabel(context.plan, usage.labelsPrinted),
      },
      402,
    );
  }

  let layout;
  if (body.presetId === "custom") {
    if (!featureAllowed(context, "customDimensions")) {
      return json({ error: "Custom dimensions are included on Plus.", upgrade: true }, 402);
    }
    if (!body.custom) return badRequest("Custom dimensions are required");
    const custom = body.custom;
    const numbers = [custom.labelWidth, custom.labelHeight, custom.marginTop, custom.marginLeft, custom.columns, custom.rows, custom.gapX, custom.gapY];
    if (numbers.some((value) => !Number.isFinite(value) || value < 0)) return badRequest("Custom dimensions must be zero or greater");
    if (custom.labelWidth <= 0 || custom.labelHeight <= 0) return badRequest("Label width and height must be greater than zero");
    if (custom.columns > 10 || custom.rows > 30) return badRequest("Custom sheets support up to 10 columns and 30 rows");
    layout = customLayout(custom);
  } else {
    const preset = getPreset(body.presetId ?? "avery-5160");
    if (!preset) return badRequest("Unknown label preset");
    layout = preset;
  }

  const design: LabelDesign = { ...DEFAULT_DESIGN, ...(body.design ?? {}) };
  design.fontSize = Math.min(18, Math.max(5, Number(design.fontSize) || 8));
  design.showOutline = design.showOutline === true;
  design.useSkuBarcode = design.useSkuBarcode !== false;
  if (!featureAllowed(context, "compareAt")) design.showCompareAt = false;

  let logo: { bytes: Uint8Array; mime: string } | null = null;
  if (featureAllowed(context, "logo") && context.hasLogo) {
    const db = await prisma();
    const shop = await db.shop.findUnique({ where: { id: context.shopId } });
    if (shop?.logoData && shop.logoMime) {
      logo = { bytes: Buffer.from(shop.logoData, "base64"), mime: shop.logoMime };
    }
  }

  const pdf = await renderLabelPdf({
    layout,
    design,
    startAt: Number.isFinite(Number(body.startAt)) ? Number(body.startAt) : 1,
    currency: context.currency,
    items,
    logo,
  });
  await addUsage(context.shopId, labels.length);
  try {
    await addPrinted(
      context.shopId,
      items.map((item) => ({ variantId: item.variant.id, quantity: item.quantity })),
    );
  } catch (error) {
    console.error("print tracking failed", error instanceof Error ? error.message : "unknown error");
  }

  const filename = labelPdfFilename(
    items.map((item) => item.variant),
    resolvePdfTimestamp({
      downloadedAt: body.downloadedAt,
      timezoneOffsetMinutes: body.timezoneOffsetMinutes,
    }),
  );

  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": pdfContentDisposition(filename),
      "Cache-Control": "private, no-store",
      "X-Labels-Printed": String(labels.length),
      "X-Plan-Limit": String(PLANS[context.plan].monthlyLabels ?? "unlimited"),
    },
  });
}
