import { AppListing } from "@/components/AppListing";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "StampTag: Barcode & Price Tags",
  description: "Install StampTag to print barcode and price-tag labels from a Shopify catalog.",
};

export default function ListingPage() {
  return <AppListing />;
}
