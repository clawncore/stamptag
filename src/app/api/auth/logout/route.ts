import { json } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";
import { clearSessionCookie, currentSessionId, deleteMerchantSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, "auth-logout", 30);
  if (limited) return limited;
  const sessionId = await currentSessionId();
  await deleteMerchantSession(sessionId);
  const response = json({ ok: true });
  response.headers.append("Set-Cookie", clearSessionCookie(request));
  return response;
}
