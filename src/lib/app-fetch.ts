type ShopifyAppBridge = {
  idToken?: () => Promise<string>;
};

function shopifyBridge(): ShopifyAppBridge | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as Window & { shopify?: ShopifyAppBridge }).shopify;
}

function embeddedInAdmin(): boolean {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  return params.has("host") || params.get("embedded") === "1";
}

async function embeddedIdToken(): Promise<string> {
  if (!embeddedInAdmin()) return "";
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const bridge = shopifyBridge();
    if (bridge?.idToken) {
      try {
        return (await bridge.idToken()) || "";
      } catch {
        return "";
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return "";
}

export async function appFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  if (!headers.has("Authorization")) {
    const token = await embeddedIdToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }
  return fetch(input, { ...init, headers });
}
