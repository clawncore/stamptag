import { requireStoreAccess } from "@/lib/guard";
import { renderBarcodePng } from "@/lib/pdf";
import type { BarcodeFormat } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await requireStoreAccess(request, { rate: { bucket: "barcode-image", limit: 60 } });
  if ("error" in access) return access.error;
  const url = new URL(request.url);
  const text = (url.searchParams.get("text") ?? "").slice(0, 48);
  const formatParam = url.searchParams.get("format") ?? "code128";
  const format: BarcodeFormat = formatParam === "ean13" || formatParam === "upca" ? formatParam : "code128";
  if (!text) return new Response("Missing barcode", { status: 400 });
  try {
    const png = await renderBarcodePng(text, format);
    return new Response(new Uint8Array(png), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch {
    const png = await renderBarcodePng(text, "code128");
    return new Response(new Uint8Array(png), {
      headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=60" },
    });
  }
}
