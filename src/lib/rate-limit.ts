import { prisma } from "./db";

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function enforceRateLimit(
  request: Request,
  bucket: string,
  limit: number,
  shopId = "anon",
  windowMs = 60_000,
): Promise<Response | null> {
  const db = await prisma();
  const id = `${bucket}:${shopId}:${clientIp(request)}`;
  const now = new Date();
  const existing = await db.rateLimit.findUnique({ where: { id } });
  if (!existing || existing.resetAt.getTime() <= now.getTime()) {
    await db.rateLimit.upsert({
      where: { id },
      create: { id, count: 1, resetAt: new Date(now.getTime() + windowMs) },
      update: { count: 1, resetAt: new Date(now.getTime() + windowMs) },
    });
    return null;
  }
  if (existing.count >= limit) {
    const retryAfter = Math.max(1, Math.ceil((existing.resetAt.getTime() - now.getTime()) / 1000));
    return Response.json(
      { error: "Too many requests" },
      {
        status: 429,
        headers: {
          "Cache-Control": "private, no-store",
          "Retry-After": String(retryAfter),
        },
      },
    );
  }
  await db.rateLimit.update({
    where: { id },
    data: { count: { increment: 1 } },
  });
  return null;
}
