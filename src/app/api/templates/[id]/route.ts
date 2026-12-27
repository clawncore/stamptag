import { prisma } from "@/lib/db";
import { badRequest, json } from "@/lib/http";
import { requireStoreAccess } from "@/lib/guard";
import { featureAllowed } from "@/lib/shop-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await requireStoreAccess(request, { write: true });
  if ("error" in access) return access.error;
  const shop = access.context;
  if (!featureAllowed(shop, "templates")) {
    return json({ error: "Saved templates are included on Pro and Plus.", upgrade: true }, 402);
  }
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    name?: string;
    config?: unknown;
    isDefault?: boolean;
  } | null;
  const db = await prisma();
  const existing = await db.labelTemplate.findFirst({ where: { id, shopId: shop.shopId } });
  if (!existing) return json({ error: "Template not found" }, 404);

  if (body?.isDefault) {
    await db.labelTemplate.updateMany({ where: { shopId: shop.shopId }, data: { isDefault: false } });
  }
  const name = body?.name?.trim();
  if (name && name.length > 80) return badRequest("Template name is too long");

  const template = await db.labelTemplate.update({
    where: { id },
    data: {
      name: name || existing.name,
      isDefault: body?.isDefault ?? existing.isDefault,
      config: body?.config ? JSON.stringify(body.config) : existing.config,
    },
  });
  return json({ template: { ...template, config: JSON.parse(template.config) } });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await requireStoreAccess(request, { write: true });
  if ("error" in access) return access.error;
  const shop = access.context;
  if (!featureAllowed(shop, "templates")) {
    return json({ error: "Saved templates are included on Pro and Plus.", upgrade: true }, 402);
  }
  const { id } = await context.params;
  const db = await prisma();
  const existing = await db.labelTemplate.findFirst({ where: { id, shopId: shop.shopId } });
  if (!existing) return json({ error: "Template not found" }, 404);
  await db.labelTemplate.delete({ where: { id } });
  return json({ ok: true });
}
