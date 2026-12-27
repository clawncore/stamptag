import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

const cookieJar = vi.hoisted(() => new Map<string, string>());

const requestHeaders = vi.hoisted(() => new Map<string, string>());

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined),
    set: (name: string, value: string) => {
      cookieJar.set(name, value);
    },
  }),
  headers: async () => ({
    get: (name: string) => requestHeaders.get(name.toLowerCase()) ?? null,
  }),
}));

import { GET as bootstrap } from "../src/app/api/bootstrap/route";
import { POST as printPdf } from "../src/app/api/print/route";
import { POST as generateBarcodes } from "../src/app/api/barcodes/generate/route";
import { GET as barcodeImage } from "../src/app/api/barcode/route";
import { POST as saveTemplate, GET as listTemplates } from "../src/app/api/templates/route";
import { PATCH as updateTemplate, DELETE as deleteTemplate } from "../src/app/api/templates/[id]/route";
import { POST as changePlan } from "../src/app/api/plan/route";
import { GET as readLogo, POST as uploadLogo, DELETE as deleteLogo } from "../src/app/api/logo/route";
import { POST as matchCsv } from "../src/app/api/csv/route";
import { GET as listOrders } from "../src/app/api/orders/route";
import { GET as readOrder } from "../src/app/api/orders/[id]/route";
import { POST as logout } from "../src/app/api/auth/logout/route";
import { GET as startAuth } from "../src/app/api/auth/route";
import { GET as callback } from "../src/app/api/auth/callback/route";
import { POST as compliance } from "../src/app/api/webhooks/compliance/route";
import { createHmac } from "node:crypto";
import { demoModeAllowed, demoWritesAllowed } from "../src/lib/demo-mode";
import { prisma } from "../src/lib/db";
import { OAUTH_STATE_COOKIE, SESSION_COOKIE } from "../src/lib/session";

const originalEnv = { ...process.env };

async function resetDb() {
  const db = await prisma();
  await db.rateLimit.deleteMany();
  await db.session.deleteMany();
  await db.oAuthState.deleteMany();
}

beforeEach(async () => {
  cookieJar.clear();
  requestHeaders.clear();
  process.env.NODE_ENV = "test";
  delete process.env.ALLOW_DEMO_MODE;
  delete process.env.ALLOW_DEMO_WRITES;
  delete process.env.SHOPIFY_API_KEY;
  delete process.env.SHOPIFY_API_SECRET;
  delete process.env.SHOPIFY_APP_URL;
  await resetDb();
});

afterEach(() => {
  process.env.NODE_ENV = originalEnv.NODE_ENV;
  process.env.ALLOW_DEMO_MODE = originalEnv.ALLOW_DEMO_MODE;
  process.env.ALLOW_DEMO_WRITES = originalEnv.ALLOW_DEMO_WRITES;
  process.env.SHOPIFY_API_KEY = originalEnv.SHOPIFY_API_KEY;
  process.env.SHOPIFY_API_SECRET = originalEnv.SHOPIFY_API_SECRET;
  process.env.SHOPIFY_APP_URL = originalEnv.SHOPIFY_APP_URL;
});

describe("demo mode gate", () => {
  it("never allows the shared demo store in production", () => {
    process.env.NODE_ENV = "production";
    process.env.ALLOW_DEMO_MODE = "true";
    process.env.ALLOW_DEMO_WRITES = "true";
    expect(demoModeAllowed()).toBe(false);
    expect(demoWritesAllowed()).toBe(false);
  });

  it("never allows the shared demo store when Shopify credentials are set", () => {
    process.env.NODE_ENV = "development";
    process.env.ALLOW_DEMO_MODE = "true";
    process.env.ALLOW_DEMO_WRITES = "true";
    process.env.SHOPIFY_API_KEY = "key";
    expect(demoModeAllowed()).toBe(false);
    expect(demoWritesAllowed()).toBe(false);
  });

  it("keeps local demo read-only unless writes are explicitly enabled", () => {
    process.env.NODE_ENV = "development";
    process.env.ALLOW_DEMO_MODE = "true";
    expect(demoModeAllowed()).toBe(true);
    expect(demoWritesAllowed()).toBe(false);
    process.env.ALLOW_DEMO_WRITES = "true";
    expect(demoWritesAllowed()).toBe(true);
  });
});

describe("anonymous store access", () => {
  it("returns 401 for store reads and mutations without a merchant session", async () => {
    process.env.NODE_ENV = "production";
    const templateParams = { params: Promise.resolve({ id: "template-1" }) };
    const orderParams = { params: Promise.resolve({ id: "order-1" }) };
    const calls = [
      bootstrap(new Request("http://localhost/api/bootstrap")),
      listTemplates(new Request("http://localhost/api/templates")),
      printPdf(new Request("http://localhost/api/print", { method: "POST", body: JSON.stringify({ quantities: { a: 1 } }) })),
      generateBarcodes(new Request("http://localhost/api/barcodes/generate", { method: "POST", body: JSON.stringify({ variantIds: ["a"] }) })),
      barcodeImage(new Request("http://localhost/api/barcode?text=ABC")),
      saveTemplate(new Request("http://localhost/api/templates", { method: "POST", body: JSON.stringify({ name: "A" }) })),
      updateTemplate(new Request("http://localhost/api/templates/template-1", { method: "PATCH", body: JSON.stringify({ name: "B" }) }), templateParams),
      deleteTemplate(new Request("http://localhost/api/templates/template-1", { method: "DELETE" }), templateParams),
      changePlan(new Request("http://localhost/api/plan", { method: "POST", body: JSON.stringify({ plan: "pro" }) })),
      readLogo(new Request("http://localhost/api/logo")),
      uploadLogo(new Request("http://localhost/api/logo", { method: "POST", body: new FormData() })),
      deleteLogo(new Request("http://localhost/api/logo", { method: "DELETE" })),
      matchCsv(new Request("http://localhost/api/csv", { method: "POST", body: JSON.stringify({ csv: "sku,qty\nA,1" }) })),
      listOrders(new Request("http://localhost/api/orders")),
      readOrder(new Request("http://localhost/api/orders/order-1"), orderParams),
    ];
    const responses = await Promise.all(calls);
    expect(responses.map((response) => response.status)).toEqual(Array(calls.length).fill(401));
  });

  it("does not serve the shared demo catalog from production bootstrap", async () => {
    process.env.NODE_ENV = "production";
    process.env.ALLOW_DEMO_MODE = "true";
    const response = await bootstrap(new Request("http://localhost/api/bootstrap"));
    expect(response.status).toBe(401);
    const payload = await response.json();
    expect(payload.catalog).toBeUndefined();
  });
});

describe("merchant sessions", () => {
  it("rejects an expired session and deletes it", async () => {
    const db = await prisma();
    const id = randomUUID();
    await db.session.create({
      data: {
        id,
        shop: "northline-supply.myshopify.com",
        state: "state",
        accessToken: "token",
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    cookieJar.set(SESSION_COOKIE, id);
    const response = await bootstrap(new Request("http://localhost/api/bootstrap"));
    expect(response.status).toBe(401);
    expect(await db.session.findUnique({ where: { id } })).toBeNull();
  });

  it("keeps a signed-in shop connected when the Shopify catalog cannot be loaded", async () => {
    const db = await prisma();
    const id = randomUUID();
    await db.session.create({
      data: {
        id,
        shop: "stamptag-connected.myshopify.com",
        state: "state",
        accessToken: "token",
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    cookieJar.set(SESSION_COOKIE, id);
    const response = await bootstrap(new Request("http://localhost/api/bootstrap"));
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.mode).toBe("shopify");
    expect(payload.shop.domain).toBe("stamptag-connected.myshopify.com");
    expect(payload.catalog).toEqual([]);
    expect(payload.catalogError).toMatch(/Shopify|Products could not be loaded/);
    await db.shop.deleteMany({ where: { domain: "stamptag-connected.myshopify.com" } });
  });

  it("loads a signed-in shop when that domain already belongs to another shop row", async () => {
    const db = await prisma();
    await db.shop.upsert({
      where: { id: "legacy-shop" },
      create: {
        id: "legacy-shop",
        domain: "legacy-connected.myshopify.com",
        name: "Legacy",
        accessToken: "old-token",
      },
      update: { domain: "legacy-connected.myshopify.com" },
    });
    const id = randomUUID();
    await db.session.create({
      data: {
        id,
        shop: "legacy-connected.myshopify.com",
        state: "state",
        accessToken: "token",
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    cookieJar.set(SESSION_COOKIE, id);
    const response = await bootstrap(new Request("http://localhost/api/bootstrap"));
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.mode).toBe("shopify");
    expect(payload.shop.domain).toBe("legacy-connected.myshopify.com");
    await db.shop.deleteMany({ where: { domain: "legacy-connected.myshopify.com" } });
  });

  it("invalidates the server session on logout", async () => {
    const db = await prisma();
    const id = randomUUID();
    await db.session.create({
      data: {
        id,
        shop: "northline-supply.myshopify.com",
        state: "state",
        accessToken: "token",
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    cookieJar.set(SESSION_COOKIE, id);
    const response = await logout(new Request("http://localhost/api/auth/logout", { method: "POST" }));
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie") ?? "").toContain("Max-Age=0");
    expect(await db.session.findUnique({ where: { id } })).toBeNull();
    cookieJar.set(SESSION_COOKIE, id);
    const blocked = await bootstrap(new Request("http://localhost/api/bootstrap"));
    expect(blocked.status).toBe(401);
  });
});

describe("rate limits and webhooks", () => {
  it("returns 429 with Retry-After after too many PDF requests", async () => {
    process.env.NODE_ENV = "development";
    process.env.ALLOW_DEMO_MODE = "true";
    process.env.ALLOW_DEMO_WRITES = "true";
    let limited: Response | null = null;
    process.env.NODE_ENV = "production";
    delete process.env.ALLOW_DEMO_MODE;
    delete process.env.ALLOW_DEMO_WRITES;
    for (let index = 0; index < 11; index += 1) {
      const response = await printPdf(
        new Request("http://localhost/api/print", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.10" },
          body: JSON.stringify({ quantities: {} }),
        }),
      );
      if (response.status === 429) limited = response;
    }
    expect(limited?.status).toBe(429);
    expect(limited?.headers.get("Retry-After")).toMatch(/^\d+$/);
  });

  it("returns 429 with Retry-After after too many barcode generate requests", async () => {
    process.env.NODE_ENV = "production";
    let limited: Response | null = null;
    for (let index = 0; index < 21; index += 1) {
      const response = await generateBarcodes(
        new Request("http://localhost/api/barcodes/generate", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.12" },
          body: JSON.stringify({ variantIds: ["a"] }),
        }),
      );
      if (response.status === 429) limited = response;
    }
    expect(limited?.status).toBe(429);
    expect(limited?.headers.get("Retry-After")).toMatch(/^\d+$/);
  });

  it("returns 429 after too many barcode image requests", async () => {
    process.env.NODE_ENV = "production";
    let limited: Response | null = null;
    for (let index = 0; index < 61; index += 1) {
      const response = await barcodeImage(
        new Request("http://localhost/api/barcode?text=ABC123", {
          headers: { "x-forwarded-for": "203.0.113.11" },
        }),
      );
      if (response.status === 429) limited = response;
    }
    expect(limited?.status).toBe(429);
    expect(limited?.headers.get("Retry-After")).toMatch(/^\d+$/);
  });

  it("rejects a compliance webhook with an invalid HMAC", async () => {
    process.env.SHOPIFY_API_SECRET = "test-secret";
    const response = await compliance(
      new Request("http://localhost/api/webhooks/compliance", {
        method: "POST",
        headers: { "x-shopify-hmac-sha256": "nope", "x-shopify-topic": "shop/redact" },
        body: JSON.stringify({ shop_domain: "northline-supply.myshopify.com" }),
      }),
    );
    expect(response.status).toBe(401);
  });

  it("starts Shopify sign-in and sets the OAuth state cookie", async () => {
    process.env.SHOPIFY_API_KEY = "test-key";
    process.env.SHOPIFY_API_SECRET = "test-secret";
    process.env.SHOPIFY_APP_URL = "https://barcode-labels-ccda.apps.grok.bot";
    const response = await startAuth(new Request("http://localhost/api/auth?shop=northline-supply.myshopify.com"));
    expect(response.status).toBe(302);
    expect(response.headers.get("location") ?? "").toContain("https://northline-supply.myshopify.com/admin/oauth/authorize?");
    expect(response.headers.get("set-cookie") ?? "").toContain(`${OAUTH_STATE_COOKIE}=`);
  });

  it("breaks Shopify sign-in out of an iframe instead of loading Admin in the frame", async () => {
    process.env.SHOPIFY_API_KEY = "test-key";
    process.env.SHOPIFY_API_SECRET = "test-secret";
    process.env.SHOPIFY_APP_URL = "https://barcode-labels-ccda.apps.grok.bot";
    const response = await startAuth(
      new Request("http://localhost/api/auth?shop=northline-supply.myshopify.com", {
        headers: { "sec-fetch-dest": "iframe" },
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type") ?? "").toContain("text/html");
    expect(response.headers.get("location")).toBeNull();
    const html = await response.text();
    expect(html).toContain("Continue to Shopify");
    expect(html).toContain('target="_top"');
    expect(html).not.toContain("window.top.location.href");
    expect(response.headers.get("set-cookie") ?? "").toContain(`${OAUTH_STATE_COOKIE}=`);
  });

  it("restarts Shopify sign-in when a valid callback has no matching OAuth state", async () => {
    process.env.SHOPIFY_API_KEY = "test-key";
    process.env.SHOPIFY_API_SECRET = "test-secret";
    process.env.SHOPIFY_APP_URL = "https://barcode-labels-ccda.apps.grok.bot";
    const params = new URLSearchParams({
      shop: "northline-supply.myshopify.com",
      code: "abc",
      state: "missing-state",
      timestamp: "1",
    });
    const message = [...params.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join("&");
    params.set("hmac", createHmac("sha256", "test-secret").update(message).digest("hex"));
    const response = await callback(new Request(`http://localhost/api/auth/callback?${params.toString()}`));
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/api/auth?shop=northline-supply.myshopify.com");
  });

  it("does not reuse a merchant session from a replayed OAuth callback without the sign-in cookie", async () => {
    process.env.SHOPIFY_API_KEY = "test-key";
    process.env.SHOPIFY_API_SECRET = "test-secret";
    process.env.SHOPIFY_APP_URL = "https://barcode-labels-ccda.apps.grok.bot";
    const db = await prisma();
    const sessionId = randomUUID();
    await db.session.create({
      data: {
        id: sessionId,
        shop: "northline-supply.myshopify.com",
        state: "used-state",
        accessToken: "token",
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await db.oAuthState.create({
      data: {
        id: "used-state",
        shop: "northline-supply.myshopify.com",
        sessionId,
        consumedAt: new Date(),
      },
    });
    const params = new URLSearchParams({
      shop: "northline-supply.myshopify.com",
      code: "abc",
      state: "used-state",
      timestamp: "1",
    });
    const message = [...params.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join("&");
    params.set("hmac", createHmac("sha256", "test-secret").update(message).digest("hex"));
    const response = await callback(new Request(`http://localhost/api/auth/callback?${params.toString()}`));
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/api/auth?shop=northline-supply.myshopify.com");
    expect(response.headers.get("set-cookie") ?? "").not.toContain(`label_session=${sessionId}`);
  });

  it("reuses a finished OAuth session only when the sign-in cookie matches", async () => {
    process.env.SHOPIFY_API_KEY = "test-key";
    process.env.SHOPIFY_API_SECRET = "test-secret";
    process.env.SHOPIFY_APP_URL = "https://barcode-labels-ccda.apps.grok.bot";
    const db = await prisma();
    const sessionId = randomUUID();
    await db.session.create({
      data: {
        id: sessionId,
        shop: "northline-supply.myshopify.com",
        state: "used-state",
        accessToken: "token",
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await db.oAuthState.create({
      data: {
        id: "used-state",
        shop: "northline-supply.myshopify.com",
        sessionId,
        consumedAt: new Date(),
      },
    });
    cookieJar.set(OAUTH_STATE_COOKIE, "used-state.northline-supply.myshopify.com");
    const params = new URLSearchParams({
      shop: "northline-supply.myshopify.com",
      code: "abc",
      state: "used-state",
      timestamp: "1",
    });
    const message = [...params.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join("&");
    params.set("hmac", createHmac("sha256", "test-secret").update(message).digest("hex"));
    const response = await callback(new Request(`http://localhost/api/auth/callback?${params.toString()}`));
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://northline-supply.myshopify.com/admin/apps/test-key");
    expect(response.headers.get("set-cookie") ?? "").toContain(`label_session=${sessionId}`);
  });

  it("accepts a signed Shopify ID token for the embedded app", async () => {
    process.env.SHOPIFY_API_KEY = "test-key";
    process.env.SHOPIFY_API_SECRET = "test-secret";
    const { shopFromIdToken } = await import("../src/lib/shopify-id-token");
    const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const header = encode({ alg: "HS256", typ: "JWT" });
    const payload = encode({
      aud: "test-key",
      dest: "https://northline-supply.myshopify.com",
      iss: "https://northline-supply.myshopify.com/admin",
      exp: Math.floor(Date.now() / 1000) + 60,
      nbf: Math.floor(Date.now() / 1000) - 5,
    });
    const signature = createHmac("sha256", "test-secret").update(`${header}.${payload}`).digest("base64url");
    expect(shopFromIdToken(`${header}.${payload}.${signature}`)).toBe("northline-supply.myshopify.com");
    expect(shopFromIdToken(`${header}.${payload}.aaaa`)).toBeNull();
  });

  it("loads the embedded shop from a Shopify ID token without a cookie session", async () => {
    process.env.SHOPIFY_API_KEY = "test-key";
    process.env.SHOPIFY_API_SECRET = "test-secret";
    const db = await prisma();
    await db.shop.deleteMany({ where: { domain: "northline-supply.myshopify.com" } });
    await db.shop.create({
      data: {
        id: "northline-supply.myshopify.com",
        domain: "northline-supply.myshopify.com",
        name: "Northline",
        accessToken: "embedded-token",
      },
    });
    const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const header = encode({ alg: "HS256", typ: "JWT" });
    const payload = encode({
      aud: "test-key",
      dest: "https://northline-supply.myshopify.com",
      iss: "https://northline-supply.myshopify.com/admin",
      exp: Math.floor(Date.now() / 1000) + 60,
      nbf: Math.floor(Date.now() / 1000) - 5,
    });
    const signature = createHmac("sha256", "test-secret").update(`${header}.${payload}`).digest("base64url");
    requestHeaders.set("authorization", `Bearer ${header}.${payload}.${signature}`);
    const response = await bootstrap(new Request("http://localhost/api/bootstrap"));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.mode).toBe("shopify");
    expect(body.shop.domain).toBe("northline-supply.myshopify.com");
    await db.shop.deleteMany({ where: { domain: "northline-supply.myshopify.com" } });
  });

  it("asks App Bridge to retry when an embedded ID token is rejected", async () => {
    process.env.NODE_ENV = "production";
    process.env.SHOPIFY_API_KEY = "test-key";
    process.env.SHOPIFY_API_SECRET = "test-secret";
    requestHeaders.set("authorization", "Bearer not-a-token");
    const response = await bootstrap(
      new Request("http://localhost/api/bootstrap", {
        headers: { authorization: "Bearer not-a-token" },
      }),
    );
    expect(response.status).toBe(401);
    expect(response.headers.get("X-Shopify-Retry-Invalid-Session-Request")).toBe("1");
  });
});
