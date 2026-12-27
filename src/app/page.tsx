import { redirect } from "next/navigation";
import { ConnectStore } from "@/components/ConnectStore";
import { LabelApp } from "@/components/LabelApp";
import { demoModeAllowed } from "@/lib/demo-mode";
import { readMerchantSession } from "@/lib/session";
import { isValidShopDomain, normalizeShopDomain, shopifyConfigured } from "@/lib/shopify-config";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ shop?: string; error?: string }>;
}) {
  const params = await searchParams;
  const shop = normalizeShopDomain(params.shop ?? "");
  const session = await readMerchantSession();
  if (!session && shopifyConfigured() && isValidShopDomain(shop)) {
    redirect(`/api/auth?shop=${encodeURIComponent(shop)}`);
  }
  if (!session && !demoModeAllowed()) {
    return <ConnectStore configured={shopifyConfigured()} error={params.error?.trim() || ""} />;
  }
  return <LabelApp />;
}
