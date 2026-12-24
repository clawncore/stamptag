import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { badRequest, json } from "@/lib/http";
import { isPlanId } from "@/lib/plans";
import { getShopContext } from "@/lib/shop-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const context = await getShopContext();
  if (context.mode !== "demo") {
    return json({ error: "Live plan changes come from Shopify Managed Pricing." }, 400);
  }
  const body = (await request.json().catch(() => null)) as { plan?: string; demoUnlock?: boolean } | null;
  const jar = await cookies();
  if (body?.plan) {
    if (!isPlanId(body.plan)) return badRequest("Unknown plan");
    jar.set("demo_plan", body.plan, { httpOnly: true, sameSite: "lax", path: "/" });
    const db = await prisma();
    await db.shop.update({ where: { id: context.shopId }, data: { plan: body.plan } });
  }
  if (typeof body?.demoUnlock === "boolean") {
    jar.set("demo_unlock", body.demoUnlock ? "1" : "0", { httpOnly: true, sameSite: "lax", path: "/" });
  }
  return json({ ok: true });
}
