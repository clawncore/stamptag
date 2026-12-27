import { prisma } from "@/lib/db";
import { badRequest, json } from "@/lib/http";
import { requireStoreAccess } from "@/lib/guard";
import { featureAllowed } from "@/lib/shop-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 200_000;

export async function GET(request: Request) {
  const access = await requireStoreAccess(request);
  if ("error" in access) return access.error;
  const context = access.context;
  if (!context.hasLogo) return new Response(null, { status: 404 });
  const db = await prisma();
  const shop = await db.shop.findUnique({ where: { id: context.shopId } });
  if (!shop?.logoData || !shop.logoMime) return new Response(null, { status: 404 });
  return new Response(Buffer.from(shop.logoData, "base64"), {
    headers: {
      "Content-Type": shop.logoMime,
      "Cache-Control": "private, no-store",
    },
  });
}

export async function POST(request: Request) {
  const access = await requireStoreAccess(request, { write: true, rate: { bucket: "logo-upload", limit: 10 } });
  if ("error" in access) return access.error;
  const context = access.context;
  if (!featureAllowed(context, "logo")) {
    return json({ error: "Logo upload is included on Plus.", upgrade: true }, 402);
  }
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return badRequest("Choose a PNG or JPEG logo");
  if (file.size > MAX_BYTES) return badRequest("Logo must be 200 KB or smaller");
  const mime = file.type;
  if (mime !== "image/png" && mime !== "image/jpeg") return badRequest("Logo must be a PNG or JPEG");
  const bytes = Buffer.from(await file.arrayBuffer());
  const db = await prisma();
  await db.shop.update({
    where: { id: context.shopId },
    data: { logoData: bytes.toString("base64"), logoMime: mime },
  });
  return json({ ok: true });
}

export async function DELETE(request: Request) {
  const access = await requireStoreAccess(request, { write: true });
  if ("error" in access) return access.error;
  const context = access.context;
  const db = await prisma();
  await db.shop.update({
    where: { id: context.shopId },
    data: { logoData: null, logoMime: null },
  });
  return json({ ok: true });
}
