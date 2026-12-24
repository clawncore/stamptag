import { json } from "@/lib/http";
import { shopifyAppUrl, shopifyConfigured, shopifyScopes } from "@/lib/shopify-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return json({
    configured: shopifyConfigured(),
    appUrl: shopifyAppUrl(),
    scopes: shopifyScopes(),
    variables: [
      {
        name: "SHOPIFY_API_KEY",
        purpose: "Client ID from the Shopify Partner Dashboard app.",
      },
      {
        name: "SHOPIFY_API_SECRET",
        purpose: "Client secret from the Shopify Partner Dashboard app.",
      },
      {
        name: "SHOPIFY_APP_URL",
        purpose: "Public HTTPS URL of this app, used for OAuth redirects.",
      },
      {
        name: "DATABASE_URL",
        purpose: "Postgres connection string. Local demo mode uses SQLite automatically.",
      },
    ],
    steps: [
      "Create an app in the Shopify Partner Dashboard.",
      "Set the app URL and allowed redirection URL to this app's public address.",
      "Add the Admin API scopes listed in shopify.app.toml.",
      "Copy the client ID and client secret into SHOPIFY_API_KEY and SHOPIFY_API_SECRET.",
      "Set SHOPIFY_APP_URL to the same public address, then open Connect and enter the shop domain.",
    ],
  });
}
