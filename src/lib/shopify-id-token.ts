import { createHmac, timingSafeEqual } from "node:crypto";
import { isValidShopDomain } from "./shopify-config";

const COMPACT_JWT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

type IdTokenClaims = {
  aud?: string | string[];
  dest?: string;
  iss?: string;
  exp?: number;
  nbf?: number;
};

function decodePart(part: string): string {
  return Buffer.from(part, "base64url").toString("utf8");
}

export function shopFromIdToken(token: string, now = Date.now()): string | null {
  const secret = process.env.SHOPIFY_API_SECRET?.trim() ?? "";
  const apiKey = process.env.SHOPIFY_API_KEY?.trim() ?? "";
  if (!secret || !apiKey || !COMPACT_JWT.test(token)) return null;

  const [headerPart, payloadPart, signaturePart] = token.split(".");
  if (!headerPart || !payloadPart || !signaturePart) return null;

  let header: { alg?: string };
  let claims: IdTokenClaims;
  try {
    header = JSON.parse(decodePart(headerPart)) as { alg?: string };
    claims = JSON.parse(decodePart(payloadPart)) as IdTokenClaims;
  } catch {
    return null;
  }
  if (header.alg !== "HS256") return null;

  const expected = createHmac("sha256", secret).update(`${headerPart}.${payloadPart}`).digest();
  const actual = Buffer.from(signaturePart, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audience.includes(apiKey)) return null;
  if (typeof claims.exp !== "number" || claims.exp * 1000 <= now) return null;
  if (typeof claims.nbf === "number" && claims.nbf * 1000 > now + 5000) return null;

  const dest = claims.dest?.replace(/\/$/, "") ?? "";
  const shop = dest.replace(/^https:\/\//, "");
  if (!isValidShopDomain(shop)) return null;
  if (claims.iss !== `https://${shop}/admin`) return null;
  return shop;
}

export function bearerToken(authorization: string | null): string {
  const value = authorization?.trim() ?? "";
  if (!value.toLowerCase().startsWith("bearer ")) return "";
  return value.slice(7).trim();
}
