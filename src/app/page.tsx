import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppListing } from "@/components/AppListing";
import { LabelApp } from "@/components/LabelApp";
import { demoModeAllowed } from "@/lib/demo-mode";
import { readMerchantSession, sessionFromIdToken, type MerchantSession } from "@/lib/session";
import { isValidShopDomain, normalizeShopDomain, shopifyConfigured } from "@/lib/shopify-config";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const shopParam = typeof params.shop === "string" ? params.shop : "";
  const shop = normalizeShopDomain(shopParam);
  const requestHeaders = await headers();
  const embedded =
    params.embedded === "1" ||
    typeof params.host === "string" ||
    requestHeaders.get("x-stamptag-embedded") === "1" ||
    requestHeaders.get("sec-fetch-dest") === "iframe";
  let session: MerchantSession | null = null;
  try {
    session = await readMerchantSession();
  } catch (error) {
    console.error("Could not read the merchant session", error instanceof Error ? error.message : "unknown error");
  }
  const idToken = typeof params.id_token === "string" ? params.id_token : "";
  if (!session && idToken) {
    try {
      session = await sessionFromIdToken(idToken);
    } catch (error) {
      console.error("Embedded Shopify sign-in failed", error instanceof Error ? error.message : "unknown error");
    }
  }
  if (!session && embedded && shopifyConfigured() && isValidShopDomain(shop)) {
    return <LabelApp connectedShop={shop} />;
  }
  if (!session && shopifyConfigured() && isValidShopDomain(shop)) {
    redirect(`/api/auth?shop=${encodeURIComponent(shop)}`);
  }
  const error = typeof params.error === "string" ? params.error.trim() : "";
  if (!session && error) {
    redirect(`/connect?error=${encodeURIComponent(error)}`);
  }
  if (!session && !demoModeAllowed()) {
    return <AppListing />;
  }
  return <LabelApp connectedShop={session?.shop ?? null} />;
}
