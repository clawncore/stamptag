import { redirect } from "next/navigation";
import { AppListing } from "@/components/AppListing";
import { LabelApp } from "@/components/LabelApp";
import { demoModeAllowed } from "@/lib/demo-mode";
import { readMerchantSession, type MerchantSession } from "@/lib/session";
import { isValidShopDomain, normalizeShopDomain, shopifyConfigured } from "@/lib/shopify-config";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ shop?: string; error?: string }>;
}) {
  const params = await searchParams;
  const shop = normalizeShopDomain(params.shop ?? "");
  let session: MerchantSession | null = null;
  try {
    session = await readMerchantSession();
  } catch (error) {
    console.error("Could not read the merchant session", error instanceof Error ? error.message : "unknown error");
  }
  if (!session && shopifyConfigured() && isValidShopDomain(shop)) {
    redirect(`/api/auth?shop=${encodeURIComponent(shop)}`);
  }
  if (!session && params.error?.trim()) {
    redirect(`/connect?error=${encodeURIComponent(params.error.trim())}`);
  }
  if (!session && !demoModeAllowed()) {
    return <AppListing />;
  }
  return <LabelApp connectedShop={session?.shop ?? null} />;
}
