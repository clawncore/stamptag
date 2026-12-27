import { demoModeAllowed, demoWritesAllowed } from "./demo-mode";
import { json } from "./http";
import { enforceRateLimit } from "./rate-limit";
import { clearSessionCookie, readMerchantSession } from "./session";
import { getShopContext, type ShopContext } from "./shop-context";

export function unauthorized(request?: Request) {
  const response = json({ error: "Unauthorized" }, 401);
  response.headers.append("Set-Cookie", clearSessionCookie(request));
  if (request?.headers.get("authorization")?.toLowerCase().startsWith("bearer ")) {
    response.headers.set("X-Shopify-Retry-Invalid-Session-Request", "1");
  }
  return response;
}

export async function requireStoreAccess(
  request: Request,
  options?: { write?: boolean; rate?: { bucket: string; limit: number } },
): Promise<{ context: ShopContext } | { error: Response }> {
  const session = await readMerchantSession();
  if (options?.rate) {
    const limited = await enforceRateLimit(
      request,
      options.rate.bucket,
      options.rate.limit,
      session?.shop ?? "anon",
    );
    if (limited) return { error: limited };
  }
  const context = await getShopContext();
  const demoOk = context.mode === "demo" && demoModeAllowed();
  if (context.mode !== "shopify" && !demoOk) {
    return { error: unauthorized(request) };
  }
  if (options?.write && context.mode === "demo" && !demoWritesAllowed()) {
    return { error: json({ error: "The local sample store is read-only." }, 403) };
  }
  return { context };
}
