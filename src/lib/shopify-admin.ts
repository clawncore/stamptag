import { API_VERSION } from "./shopify-config";
import { planFromSubscriptionName } from "./plans";
import type { PlanId } from "./types";
import { resolveVariantImageUrl } from "./product-image";
import type { CatalogVariant, PurchaseOrderLine, PurchaseOrderSummary } from "./types";

type GraphQlResponse<T> = { data?: T; errors?: Array<{ message: string; extensions?: { code?: string } }> };

export const CATALOG_VARIANT_PAGE_SIZE = 25;

async function adminGraphql<T>(shop: string, token: string, query: string, variables?: Record<string, unknown>): Promise<T> {
  const response = await fetch(`https://${shop}/admin/api/${API_VERSION}/graphql.json`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": token,
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!response.ok) {
    throw new Error(`Shopify Admin API returned ${response.status}`);
  }
  const payload = (await response.json()) as GraphQlResponse<T>;
  if (payload.errors?.length) {
    throw new Error(
      payload.errors
        .map((error) => [error.extensions?.code, error.message].filter(Boolean).join(": "))
        .join("; "),
    );
  }
  if (!payload.data) throw new Error("Shopify Admin API returned no data");
  return payload.data;
}

function catalogQuery(pageSize: number) {
  return `#graphql
    query Catalog($cursor: String) {
      productVariants(first: ${pageSize}, after: $cursor) {
        pageInfo { hasNextPage endCursor }
        nodes {
          id
          title
          sku
          barcode
          price
          compareAtPrice
          inventoryQuantity
          media(first: 1) {
            nodes {
              preview { image { url } }
              ... on MediaImage { image { url } }
            }
          }
          product {
            id
            title
            featuredMedia { preview { image { url } } }
            collections(first: 10) { nodes { id } }
          }
        }
      }
    }
  `;
}

type CatalogVariantNode = {
  id: string;
  title: string;
  sku: string | null;
  barcode: string | null;
  price: string;
  compareAtPrice: string | null;
  inventoryQuantity: number | null;
  media: {
    nodes: Array<{
      image?: { url: string | null } | null;
      preview?: { image?: { url: string | null } | null } | null;
    }>;
  };
  product: {
    id: string;
    title: string;
    featuredMedia: { preview: { image: { url: string | null } | null } | null } | null;
    collections: { nodes: Array<{ id: string }> };
  };
};

type CatalogPage = {
  productVariants: {
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
    nodes: CatalogVariantNode[];
  };
};

async function fetchCatalogPage(shop: string, token: string, cursor: string | null, pageSize: number): Promise<CatalogPage> {
  try {
    return await adminGraphql<CatalogPage>(shop, token, catalogQuery(pageSize), { cursor });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (pageSize > 10 && /MAX_COST_EXCEEDED|max cost/i.test(message)) {
      return fetchCatalogPage(shop, token, cursor, 10);
    }
    throw error;
  }
}

export async function fetchShopifyCatalog(shop: string, token: string): Promise<CatalogVariant[]> {
  const variants: CatalogVariant[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 80; page += 1) {
    const data = await fetchCatalogPage(shop, token, cursor, CATALOG_VARIANT_PAGE_SIZE);
    for (const variant of data.productVariants.nodes) {
      const media = variant.media.nodes[0];
      variants.push({
        id: variant.id,
        productId: variant.product.id,
        productTitle: variant.product.title,
        variantTitle: variant.title,
        sku: variant.sku ?? "",
        barcode: variant.barcode ?? "",
        price: variant.price,
        compareAtPrice: variant.compareAtPrice,
        inventoryQuantity: variant.inventoryQuantity ?? 0,
        collectionIds: variant.product.collections.nodes.map((collection) => collection.id),
        imageUrl: resolveVariantImageUrl({
          variantMediaUrl: media?.image?.url ?? media?.preview?.image?.url,
          featuredMediaUrl: variant.product.featuredMedia?.preview?.image?.url,
        }),
      });
    }
    if (!data.productVariants.pageInfo.hasNextPage) break;
    cursor = data.productVariants.pageInfo.endCursor;
  }
  return variants;
}

export async function fetchShopifyCollections(shop: string, token: string) {
  const data = await adminGraphql<{
    collections: { nodes: Array<{ id: string; title: string }> };
  }>(
    shop,
    token,
    `#graphql
      query Collections {
        collections(first: 50) { nodes { id title } }
      }
    `,
  );
  return data.collections.nodes;
}

export async function fetchShopifyPurchaseOrders(shop: string, token: string): Promise<PurchaseOrderSummary[]> {
  const data = await adminGraphql<{
    inventoryPurchaseOrders: {
      nodes: Array<{
        id: string;
        name: string;
        status: string;
        origin: { supplierName: string | null } | null;
        lineItems: { nodes: Array<{ id: string }> };
      }>;
    };
  }>(
    shop,
    token,
    `#graphql
      query PurchaseOrders {
        inventoryPurchaseOrders(first: 25) {
          nodes {
            id
            name
            status
            origin { supplierName }
            lineItems(first: 1) { nodes { id } }
          }
        }
      }
    `,
  );
  return data.inventoryPurchaseOrders.nodes.map((order) => ({
    id: order.id,
    name: order.name,
    status: order.status,
    supplierName: order.origin?.supplierName ?? "Supplier",
    kind: "purchase_order" as const,
    lineCount: order.lineItems.nodes.length,
  }));
}

export async function fetchShopifyPurchaseOrderLines(
  shop: string,
  token: string,
  id: string,
): Promise<PurchaseOrderLine[]> {
  const data = await adminGraphql<{
    inventoryPurchaseOrder: {
      lineItems: {
        nodes: Array<{
          title: string;
          variantTitle: string | null;
          supplierSku: string | null;
          totalQuantity: number;
          inventoryItem: {
            sku: string | null;
            variants: { nodes: Array<{ id: string }> };
          } | null;
        }>;
      };
    } | null;
  }>(
    shop,
    token,
    `#graphql
      query PurchaseOrder($id: ID!) {
        inventoryPurchaseOrder(id: $id) {
          lineItems(first: 100) {
            nodes {
              title
              variantTitle
              supplierSku
              totalQuantity
              inventoryItem {
                sku
                variants(first: 1) { nodes { id } }
              }
            }
          }
        }
      }
    `,
    { id },
  );
  return (data.inventoryPurchaseOrder?.lineItems.nodes ?? []).map((line) => ({
    variantId: line.inventoryItem?.variants.nodes[0]?.id ?? "",
    quantity: line.totalQuantity,
    title: line.title,
    variantTitle: line.variantTitle ?? "",
    sku: line.inventoryItem?.sku ?? line.supplierSku ?? "",
  }));
}

export async function fetchShopifyTransfers(shop: string, token: string): Promise<PurchaseOrderSummary[]> {
  const data = await adminGraphql<{
    inventoryTransfers: {
      nodes: Array<{ id: string; name: string; status: string }>;
    };
  }>(
    shop,
    token,
    `#graphql
      query Transfers {
        inventoryTransfers(first: 25) {
          nodes { id name status }
        }
      }
    `,
  );
  return data.inventoryTransfers.nodes.map((transfer) => ({
    id: transfer.id,
    name: transfer.name,
    status: transfer.status,
    supplierName: "Inventory transfer",
    kind: "transfer" as const,
    lineCount: 0,
  }));
}

export async function fetchActivePlan(shop: string, token: string): Promise<PlanId | null> {
  const data = await adminGraphql<{
    currentAppInstallation: {
      activeSubscriptions: Array<{ name: string; status: string }>;
    } | null;
  }>(
    shop,
    token,
    `#graphql
      query ActivePlan {
        currentAppInstallation {
          activeSubscriptions { name status }
        }
      }
    `,
  );
  const active = (data.currentAppInstallation?.activeSubscriptions ?? []).filter(
    (subscription) => subscription.status === "ACTIVE",
  );
  for (const subscription of active) {
    const plan = planFromSubscriptionName(subscription.name);
    if (plan) return plan;
  }
  return active.length === 0 ? "free" : null;
}

export async function writeVariantBarcodes(
  shop: string,
  token: string,
  updates: Array<{ productId: string; variantId: string; barcode: string }>,
) {
  const byProduct = new Map<string, Array<{ id: string; barcode: string }>>();
  for (const update of updates) {
    const list = byProduct.get(update.productId) ?? [];
    list.push({ id: update.variantId, barcode: update.barcode });
    byProduct.set(update.productId, list);
  }
  for (const [productId, variants] of byProduct) {
    await adminGraphql(
      shop,
      token,
      `#graphql
        mutation WriteBarcodes($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
          productVariantsBulkUpdate(productId: $productId, variants: $variants) {
            userErrors { field message }
          }
        }
      `,
      { productId, variants },
    );
  }
}
