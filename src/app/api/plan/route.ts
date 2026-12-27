import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { badRequest, json } from "@/lib/http";
import { isPlanId } from "@/lib/plans";
import { requireStoreAccess } from "@/lib/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const access = await requireStoreAccess(request, { write: true });
  if ("error" in access) return access.error;
  const context = access.context;
  if (context.mode !== "demo") {
    return json({ error: "Live plan changes come from Shopify Managed Pricing." }, 400);
  }
  const body = (await request.json().catch(() => null)) as { plan?: string } | null;
  if (!body?.plan || !isPlanId(body.plan)) return badRequest("Unknown plan");
  const jar = await cookies();
  jar.set("demo_plan", body.plan, { httpOnly: true, sameSite: "lax", path: "/" });
  const db = await prisma();
  await db.shop.update({ where: { id: context.shopId }, data: { plan: body.plan } });
  return json({ ok: true, plan: body.plan });
}
