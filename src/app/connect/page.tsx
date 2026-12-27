import { redirect } from "next/navigation";
import { ConnectStore } from "@/components/ConnectStore";
import { readMerchantSession } from "@/lib/session";
import { shopifyConfigured } from "@/lib/shopify-config";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Install StampTag",
  description: "Connect a Shopify store to install StampTag.",
};

export default async function ConnectPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  try {
    const session = await readMerchantSession();
    if (session) redirect("/");
  } catch (error) {
    console.error("Could not read the merchant session", error instanceof Error ? error.message : "unknown error");
  }
  return <ConnectStore configured={shopifyConfigured()} error={params.error?.trim() || ""} />;
}
