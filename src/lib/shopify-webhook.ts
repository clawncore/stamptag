import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyShopifyWebhookHmac(rawBody: string, hmacHeader: string | null): boolean {
  const secret = process.env.SHOPIFY_API_SECRET?.trim() ?? "";
  const hmac = hmacHeader?.trim() ?? "";
  if (!secret || !hmac) return false;
  const digest = createHmac("sha256", secret).update(rawBody, "utf8").digest("base64");
  const left = Buffer.from(digest);
  const right = Buffer.from(hmac);
  return left.length === right.length && timingSafeEqual(left, right);
}
