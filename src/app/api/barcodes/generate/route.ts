import { findDuplicateBarcodes, planBarcodeGeneration } from "@/lib/barcodes";
import { prisma } from "@/lib/db";
import { badRequest, json } from "@/lib/http";
import { requireStoreAccess } from "@/lib/guard";
import { loadCatalog } from "@/lib/shop-context";
import { writeVariantBarcodes } from "@/lib/shopify-admin";
import type { BarcodeFormat } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const access = await requireStoreAccess(request, { write: true, rate: { bucket: "barcode-generate", limit: 20 } });
  if ("error" in access) return access.error;
  const context = access.context;
  const body = (await request.json().catch(() => null)) as {
    variantIds?: string[];
    format?: BarcodeFormat;
    overwriteExisting?: boolean;
  } | null;
  if (!body?.variantIds?.length) return badRequest("Select at least one variant");
  if (body.variantIds.length > 500) return badRequest("Generate at most 500 barcodes at a time");
  const format = body.format ?? "code128";
  if (format !== "code128" && format !== "ean13" && format !== "upca") {
    return badRequest("Unsupported barcode format");
  }
  const catalog = await loadCatalog(context);
  const plan = planBarcodeGeneration(catalog, {
    variantIds: body.variantIds,
    format,
    overwriteExisting: Boolean(body.overwriteExisting),
  });

  const db = await prisma();
  for (const assignment of plan.assigned) {
    await db.barcodeOverride.upsert({
      where: { shopId_variantId: { shopId: context.shopId, variantId: assignment.variantId } },
      create: { shopId: context.shopId, variantId: assignment.variantId, barcode: assignment.barcode },
      update: { barcode: assignment.barcode },
    });
  }

  if (context.mode === "shopify" && context.accessToken && plan.assigned.length > 0) {
    const byId = new Map(catalog.map((variant) => [variant.id, variant]));
    await writeVariantBarcodes(
      context.domain,
      context.accessToken,
      plan.assigned.map((assignment) => ({
        productId: byId.get(assignment.variantId)?.productId ?? "",
        variantId: assignment.variantId,
        barcode: assignment.barcode,
      })),
    );
  }

  const nextCatalog = await loadCatalog(context);
  return json({
    ...plan,
    duplicates: findDuplicateBarcodes(nextCatalog),
    catalog: nextCatalog,
  });
}
