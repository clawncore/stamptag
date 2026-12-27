import { matchCsvRows, parseLabelCsv } from "@/lib/csv";
import { requireStoreAccess } from "@/lib/guard";
import { featureAllowed, loadCatalog } from "@/lib/shop-context";
import { badRequest, json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const access = await requireStoreAccess(request, { rate: { bucket: "csv", limit: 20 } });
  if ("error" in access) return access.error;
  const context = access.context;
  if (!featureAllowed(context, "csv")) {
    return json({ error: "CSV upload is included on Pro and Plus.", upgrade: true }, 402);
  }
  const contentType = request.headers.get("content-type") ?? "";
  let text = "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return badRequest("Choose a CSV file");
    if (file.size > 1_000_000) return badRequest("CSV must be 1 MB or smaller");
    text = await file.text();
  } else {
    const body = (await request.json().catch(() => null)) as { csv?: string } | null;
    text = body?.csv ?? "";
  }
  if (!text.trim()) return badRequest("CSV is empty");
  if (text.length > 1_000_000) return badRequest("CSV must be 1 MB or smaller");

  const parsed = parseLabelCsv(text);
  if (parsed.rows.length > 2000) return badRequest("CSV can include at most 2000 rows");
  const catalog = await loadCatalog(context);
  return json(matchCsvRows(parsed.rows, catalog, parsed.errors));
}
