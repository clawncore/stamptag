import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { badRequest, json } from "@/lib/http";
import { requireStoreAccess } from "@/lib/guard";
import { featureAllowed } from "@/lib/shop-context";
import { DEFAULT_DESIGN } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const access = await requireStoreAccess(request);
  if ("error" in access) return access.error;
  const context = access.context;
  const db = await prisma();
  const templates = await db.labelTemplate.findMany({
    where: { shopId: context.shopId },
    orderBy: { updatedAt: "desc" },
  });
  return json({
    templates: templates.map((template) => ({
      ...template,
      config: JSON.parse(template.config),
    })),
  });
}

export async function POST(request: Request) {
  const access = await requireStoreAccess(request, { write: true });
  if ("error" in access) return access.error;
  const context = access.context;
  const body = (await request.json().catch(() => null)) as {
    name?: string;
    config?: unknown;
    isDefault?: boolean;
    duplicateOf?: string;
  } | null;
  const db = await prisma();
  if (!featureAllowed(context, "templates")) {
    return json({ error: "Saved templates are included on Pro and Plus.", upgrade: true }, 402);
  }
  const existing = await db.labelTemplate.count({ where: { shopId: context.shopId } });
  if (existing >= 1 && !featureAllowed(context, "multiTemplate")) {
    return json({ error: "Multi-location and team templates are included on Plus.", upgrade: true }, 402);
  }
  if (existing >= 40) return badRequest("A store can save at most 40 templates");

  let name = body?.name?.trim() || "Untitled template";
  let config = body?.config ?? DEFAULT_DESIGN;
  if (body?.duplicateOf) {
    const source = await db.labelTemplate.findFirst({
      where: { id: body.duplicateOf, shopId: context.shopId },
    });
    if (!source) return badRequest("Template not found");
    name = `${source.name} copy`;
    config = JSON.parse(source.config);
  }
  if (name.length > 80) return badRequest("Template name is too long");

  if (body?.isDefault) {
    await db.labelTemplate.updateMany({ where: { shopId: context.shopId }, data: { isDefault: false } });
  }

  const template = await db.labelTemplate.create({
    data: {
      id: randomUUID(),
      shopId: context.shopId,
      name,
      isDefault: Boolean(body?.isDefault) || existing === 0,
      config: JSON.stringify(config),
    },
  });
  return json({ template: { ...template, config: JSON.parse(template.config) } });
}
