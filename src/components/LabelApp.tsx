"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AppProvider,
  Badge,
  Banner,
  BlockStack,
  Box,
  Button,
  Card,
  Checkbox,
  Divider,
  FormLayout,
  Frame,
  InlineStack,
  TopBar,
  Layout,
  Modal,
  Navigation,
  Page,
  Select,
  Text,
  TextField,
  Toast,
} from "@shopify/polaris";
import en from "@shopify/polaris/locales/en.json";
import {
  BarcodeIcon,
  ConnectIcon,
  NoteIcon,
  PlanIcon,
  PrintIcon,
  QuestionCircleIcon,
} from "@shopify/polaris-icons";
import { appFetch } from "@/lib/app-fetch";
import { LabelPreview } from "./LabelPreview";
import { ProductThumb } from "./ProductThumb";
import { SheetPicker } from "./SheetPicker";
import { SiteFooter } from "./SiteFooter";
import { filenameFromContentDisposition, formatPdfTimestamp } from "@/lib/pdf-filename";
import {
  filtersAreActive,
  matchesCatalogFilters,
  type BarcodeFilter,
  type JobFilter,
  type PrintFilter,
  type StockFilter,
} from "@/lib/catalog-filter";
import {
  printedBadge,
  printedCount,
  printedTodayCount,
  reprintConfirmMessage,
  reprintProductCount,
  type PrintedRecord,
} from "@/lib/print-track";
import { customLayout } from "@/lib/presets";
import {
  DEFAULT_DESIGN,
  type BarcodeFormat,
  type CatalogVariant,
  type LabelDesign,
  type LabelPreset,
  type PlanId,
  type Unit,
} from "@/lib/types";

type DuplicateGroup = {
  barcode: string;
  variants: Array<{ id: string; productTitle: string; variantTitle: string; sku: string }>;
};

type Template = {
  id: string;
  name: string;
  isDefault: boolean;
  config: LabelDesign & { presetId?: string };
};

type PlanCard = {
  id: PlanId;
  name: string;
  priceLabel: string;
  features: string[];
};

type Bootstrap = {
  mode: "demo" | "shopify" | "setup";
  shopifyConfigured: boolean;
  shop: { name: string; domain: string; currency: string };
  plan: PlanId;
  plans: Record<PlanId, PlanCard>;
  usage: { yearMonth: string; labelsPrinted: number; remaining: number | null; limit: number | null; label: string };
  features: {
    purchaseOrders: boolean;
    csv: boolean;
    templates: boolean;
    compareAt: boolean;
    customDimensions: boolean;
    logo: boolean;
    multiTemplate: boolean;
  };
  hasLogo: boolean;
  pricingUrl: string | null;
  presets: LabelPreset[];
  collections: Array<{ id: string; title: string }>;
  catalog: CatalogVariant[];
  printed?: Record<string, PrintedRecord>;
  catalogError?: string | null;
  duplicates: DuplicateGroup[];
  templates: Template[];
  defaultDesign: LabelDesign;
};

type OrderSummary = {
  id: string;
  name: string;
  status: string;
  supplierName: string;
  kind: "purchase_order" | "transfer";
};

type View = "print" | "barcodes" | "templates" | "plan" | "connect";

const SAMPLE_CSV = "SKU,quantity\nHLS-L,2\nMUG-12-SLATE,3\nMISSING-SKU,1\n012345678905,1\n";

export function LabelApp({ connectedShop = null }: { connectedShop?: string | null }) {
  const [view, setView] = useState<View>("print");
  const [data, setData] = useState<Bootstrap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [collectionId, setCollectionId] = useState("all");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [presetId, setPresetId] = useState("avery-5160");
  const [design, setDesign] = useState<LabelDesign>(DEFAULT_DESIGN);
  const [startAt, setStartAt] = useState(1);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [orderId, setOrderId] = useState("");
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [csvResult, setCsvResult] = useState<string | null>(null);
  const [overwrite, setOverwrite] = useState(false);
  const [genFormat, setGenFormat] = useState<BarcodeFormat>("ean13");
  const [templateName, setTemplateName] = useState("Shelf tag");
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [shopDomain, setShopDomain] = useState("");
  const [busy, setBusy] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [embedded, setEmbedded] = useState(false);
  const [printFilter, setPrintFilter] = useState<PrintFilter>("all");
  const [stockFilter, setStockFilter] = useState<StockFilter>("all");
  const [barcodeFilter, setBarcodeFilter] = useState<BarcodeFilter>("all");
  const [jobFilter, setJobFilter] = useState<JobFilter>("all");
  const [barcodeQuery, setBarcodeQuery] = useState("");
  const [barcodeListFilter, setBarcodeListFilter] = useState<BarcodeFilter>("all");
  const [visibleCount, setVisibleCount] = useState(40);
  const [logoUrl, setLogoUrl] = useState("");
  const [limitBanner, setLimitBanner] = useState<string | null>(null);
  const [limitTitle, setLimitTitle] = useState("Upgrade to continue");
  const [custom, setCustom] = useState({
    unit: "in" as Unit,
    labelWidth: 2.625,
    labelHeight: 1,
    marginTop: 0.5,
    marginLeft: 0.1875,
    columns: 3,
    rows: 10,
    gapX: 0.125,
    gapY: 0,
  });

  const refresh = useCallback(async () => {
    const response = await appFetch("/api/bootstrap");
    if (response.status === 401) {
      const embedded = new URLSearchParams(window.location.search).has("host");
      if (!embedded) window.location.href = "/";
      throw new Error("Shopify sign-in did not finish. Reopen StampTag from the store admin.");
    }
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      throw new Error(payload?.error || "Could not load the label printer");
    }
    const payload = (await response.json()) as Bootstrap;
    setData(payload);
    if (payload.catalogError) setError(payload.catalogError);
    const defaults = payload.templates.find((template) => template.isDefault);
    if (defaults?.config) {
      setDesign({
        ...DEFAULT_DESIGN,
        ...defaults.config,
        showCompareAt: payload.features.compareAt ? defaults.config.showCompareAt : false,
      });
      if (defaults.config.presetId) setPresetId(defaults.config.presetId);
    } else if (!payload.features.compareAt) {
      setDesign((current) => ({ ...current, showCompareAt: false }));
    }
    setQuantities((current) => {
      const next = { ...current };
      for (const variant of payload.catalog) {
        if (next[variant.id] == null) next[variant.id] = 0;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    refresh().catch((err: unknown) => setError(err instanceof Error ? err.message : "Load failed"));
  }, [refresh]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setEmbedded(params.get("embedded") === "1" || params.has("host"));
  }, []);

  useEffect(() => {
    if (!data?.hasLogo) {
      setLogoUrl("");
      return;
    }
    let active = true;
    let objectUrl = "";
    appFetch("/api/logo")
      .then((response) => (response.ok ? response.blob() : null))
      .then((blob) => {
        if (!active || !blob) return;
        objectUrl = URL.createObjectURL(blob);
        setLogoUrl(objectUrl);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [data?.hasLogo]);


  useEffect(() => {
    if (data?.mode === "shopify") {
      setCsvText((current) => (current === SAMPLE_CSV ? "SKU,quantity\n" : current));
    }
  }, [data?.mode]);

  useEffect(() => {
    if (!data?.features.purchaseOrders) return;
    appFetch("/api/orders")
      .then((response) => response.json())
      .then((payload: { orders?: OrderSummary[] }) => setOrders(payload.orders ?? []))
      .catch(() => setOrders([]));
  }, [data?.features.purchaseOrders]);

  const preset = data?.presets.find((item) => item.id === presetId);
  const layout = presetId === "custom" ? customLayout(custom) : preset;
  useEffect(() => {
    if (!layout || layout.kind !== "sheet") return;
    const slots = layout.columns * layout.rows;
    if (startAt < 1 || startAt > slots) setStartAt(1);
  }, [layout, startAt]);
  const visible = useMemo(() => {
    const catalog = data?.catalog ?? [];
    return catalog.filter((variant) =>
      matchesCatalogFilters(
        variant,
        { query, collectionId, print: printFilter, stock: stockFilter, barcode: barcodeFilter, job: jobFilter },
        data?.printed,
        quantities,
      ),
    );
  }, [barcodeFilter, collectionId, data?.catalog, data?.printed, jobFilter, printFilter, quantities, query, stockFilter]);
  const barcodeRows = useMemo(() => {
    const catalog = data?.catalog ?? [];
    return catalog.filter((variant) =>
      matchesCatalogFilters(
        variant,
        { query: barcodeQuery, collectionId: "all", print: "all", stock: "all", barcode: barcodeListFilter, job: "all" },
        data?.printed,
        {},
      ),
    );
  }, [barcodeListFilter, barcodeQuery, data?.catalog, data?.printed]);
  const filtersActive = filtersAreActive({
    collectionId,
    print: printFilter,
    stock: stockFilter,
    barcode: barcodeFilter,
    job: jobFilter,
  });
  useEffect(() => {
    setVisibleCount(40);
  }, [barcodeFilter, collectionId, jobFilter, printFilter, query, stockFilter]);
  const shown = visible.slice(0, visibleCount);
  const visibleSelectedCount = visible.filter((variant) => selected[variant.id]).length;
  const allVisibleSelected = visible.length > 0 && visibleSelectedCount === visible.length;

  const signedInShop = data?.mode === "shopify" ? data.shop.domain : connectedShop;
  const labelCount = Object.values(quantities).reduce((sum, value) => sum + (value > 0 ? value : 0), 0);
  const previewVariant = visible.find((variant) => (quantities[variant.id] ?? 0) > 0) ?? visible[0] ?? null;
  const missing = (data?.catalog ?? []).filter((variant) => !variant.barcode.trim());
  const reprintCount = reprintProductCount(quantities, data?.printed);
  const queuedProductCount = Object.values(quantities).filter((quantity) => quantity > 0).length;
  const reprintOnly = reprintCount > 0 && reprintCount === queuedProductCount;

  function applyVisibleQuantities(nextQuantity: (variant: CatalogVariant) => number) {
    setQuantities((current) => {
      const next = { ...current };
      for (const variant of visible) next[variant.id] = nextQuantity(variant);
      return next;
    });
    setSelected((current) => {
      const next = { ...current };
      for (const variant of visible) next[variant.id] = nextQuantity(variant) > 0;
      return next;
    });
  }

  function setAll(value: number | "stock") {
    applyVisibleQuantities((variant) => (value === "stock" ? Math.max(0, variant.inventoryQuantity) : value));
  }

  function toggleVariant(variantId: string, checked: boolean) {
    setSelected((current) => ({ ...current, [variantId]: checked }));
    setQuantities((current) => {
      const quantity = current[variantId] ?? 0;
      if (checked && quantity <= 0) return { ...current, [variantId]: 1 };
      if (!checked) return { ...current, [variantId]: 0 };
      return current;
    });
  }

  async function loadOrder(id: string) {
    setOrderId(id);
    if (!id) return;
    const response = await appFetch(`/api/orders/${encodeURIComponent(id)}`);
    const payload = (await response.json()) as { lines?: Array<{ variantId: string; quantity: number }>; error?: string };
    if (!response.ok) {
      setError(payload.error ?? "Could not load that order");
      return;
    }
    setQuantities((current) => {
      const next = { ...current };
      for (const key of Object.keys(next)) next[key] = 0;
      for (const line of payload.lines ?? []) next[line.variantId] = line.quantity;
      return next;
    });
    setToast("Purchase order quantities loaded. Review them before printing.");
  }

  async function matchPoQuantities() {
    if (!orderId) {
      setToast("Choose a purchase order first");
      return;
    }
    await loadOrder(orderId);
  }

  async function uploadCsv() {
    setBusy(true);
    try {
      const response = await appFetch("/api/csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv: csvText }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "CSV upload failed");
        return;
      }
      setQuantities((current) => {
        const next = { ...current };
        for (const row of payload.matched ?? []) next[row.variantId] = row.quantity;
        return next;
      });
      const unmatched = (payload.unmatched ?? []).map((row: { key: string }) => row.key).join(", ");
      const errors = (payload.errors ?? [])
        .map((row: { line?: number; message: string }) => (row.line ? `Line ${row.line}: ${row.message}` : row.message))
        .join(" ");
      setCsvResult(
        `${payload.matched?.length ?? 0} matched. ${payload.unmatched?.length ?? 0} unmatched${unmatched ? `: ${unmatched}` : ""}.${errors ? ` ${errors}` : ""}`,
      );
    } finally {
      setBusy(false);
    }
  }

  function printActionLabel() {
    if (busy) return "Preparing PDF…";
    if (reprintOnly && labelCount === 1) return "Print again";
    if (reprintOnly && labelCount > 1) return `Print ${labelCount} labels again`;
    if (labelCount === 1) return "Print 1 label";
    if (labelCount > 1) return `Print ${labelCount} labels`;
    return "Print labels";
  }

  function savePdf(url: string, filename: string) {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
  }

  async function preparePdf(mode: "print" | "download") {
    if (layout?.kind === "sheet" && startAt > 1) {
      const proceed = window.confirm(
        `This job starts at sticker ${startAt}. The first ${startAt - 1} stickers on the sheet will stay blank, so the page can look almost empty. Start at sticker 1 for a full sheet.`,
      );
      if (!proceed) return;
    }
    if (reprintCount > 0) {
      const proceed = window.confirm(reprintConfirmMessage(reprintCount));
      if (!proceed) return;
    }
    const printWindow = mode === "print" ? window.open("", "_blank") : null;
    setBusy(true);
    setError(null);
    let objectUrl: string | null = null;
    try {
      const response = await appFetch("/api/print", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          presetId,
          custom: presetId === "custom" ? custom : undefined,
          design,
          startAt,
          quantities,
          downloadedAt: formatPdfTimestamp(new Date()),
          timezoneOffsetMinutes: new Date().getTimezoneOffset(),
        }),
      });
      if (!response.ok) {
        printWindow?.close();
        const payload = await response.json().catch(() => ({ error: "Print failed" }));
        if (payload.upgrade) {
          setLimitTitle(payload.remaining != null ? "Monthly label limit reached" : "Upgrade to continue");
          setLimitBanner(payload.error ?? "This plan cannot print that job.");
          setError(null);
        } else {
          setError(payload.error ?? "Print failed");
        }
        return;
      }
      setLimitBanner(null);
      const blob = await response.blob();
      const filename = filenameFromContentDisposition(response.headers.get("Content-Disposition")) ?? "labels.pdf";
      const url = URL.createObjectURL(blob);
      objectUrl = url;
      const printed = response.headers.get("X-Labels-Printed") ?? String(labelCount);
      if (mode === "download") {
        savePdf(url, filename);
        setToast(`Downloaded ${printed} ${printed === "1" ? "label" : "labels"}`);
      } else if (!printWindow) {
        savePdf(url, filename);
        setToast("Pop-up blocked. The PDF was downloaded instead.");
      } else {
        let printedOnce = false;
        const triggerPrint = () => {
          if (printedOnce || printWindow.closed) return;
          printedOnce = true;
          try {
            printWindow.focus();
            printWindow.print();
          } catch {
            // The PDF stays open so the merchant can print from the viewer.
          }
        };
        printWindow.addEventListener("load", triggerPrint);
        printWindow.location.href = url;
        window.setTimeout(triggerPrint, 800);
        setToast(`Opened ${printed} ${printed === "1" ? "label" : "labels"} to print`);
      }
      window.setTimeout(() => {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      }, 5 * 60_000);
      setStartAt(1);
      setQuantities((current) => {
        const next = { ...current };
        for (const variantId of Object.keys(next)) next[variantId] = 0;
        return next;
      });
      setSelected({});
      await refresh();
    } catch {
      printWindow?.close();
      setError("Print failed");
    } finally {
      setBusy(false);
    }
  }

  async function generateBarcodes(variantIds?: string[], format: BarcodeFormat = genFormat) {
    const selectedIds = Object.entries(selected)
      .filter(([, on]) => on)
      .map(([id]) => id);
    const targets = (variantIds ?? (selectedIds.length ? selectedIds : missing.map((variant) => variant.id))).slice(0, 500);
    if (targets.length === 0) {
      setToast(overwrite ? "Select variants to overwrite, or leave overwrite off." : "Every variant already has a barcode.");
      return;
    }
    setBusy(true);
    try {
      const response = await appFetch("/api/barcodes/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantIds: targets, format, overwriteExisting: overwrite }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Barcode generation failed");
        return;
      }
      const assigned = payload.assigned?.length ?? 0;
      const leftover = Math.max(0, (variantIds ?? missing.map((variant) => variant.id)).length - targets.length);
      setToast(
        leftover
          ? `Assigned ${assigned} barcodes. ${leftover} still need a barcode. Generate again to finish.`
          : `Assigned ${assigned} barcodes. Skipped ${payload.skippedExisting?.length ?? 0} existing.`,
      );
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function saveTemplate() {
    const config = { ...design, presetId };
    const response = editingTemplateId
      ? await appFetch(`/api/templates/${editingTemplateId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: templateName, config }),
        })
      : await appFetch("/api/templates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: templateName, config, isDefault: true }),
        });
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error ?? "Could not save template");
      return;
    }
    setEditingTemplateId(null);
    setToast(editingTemplateId ? "Template updated" : "Template saved");
    await refresh();
  }

  async function templateAction(id: string, action: "default" | "duplicate" | "delete", name?: string) {
    if (action === "delete") {
      await appFetch(`/api/templates/${id}`, { method: "DELETE" });
      if (editingTemplateId === id) setEditingTemplateId(null);
    } else if (action === "duplicate") {
      const response = await appFetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ duplicateOf: id }),
      });
      const payload = await response.json();
      if (!response.ok) setError(payload.error ?? "Could not duplicate template");
    } else {
      await appFetch(`/api/templates/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDefault: true, name }),
      });
    }
    await refresh();
  }

  async function renameTemplate(id: string, name: string) {
    await appFetch(`/api/templates/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    await refresh();
  }

  async function setDemoPlan(plan: PlanId) {
    await appFetch("/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan }),
    });
    setLimitBanner(null);
    await refresh();
  }

  function managePlan() {
    if (data?.mode === "shopify" && data.pricingUrl) {
      window.open(data.pricingUrl, "_blank", "noopener,noreferrer");
      return;
    }
    setView("plan");
  }

  async function uploadLogo(file: File | undefined) {
    if (!file) return;
    const form = new FormData();
    form.set("file", file);
    const response = await appFetch("/api/logo", { method: "POST", body: form });
    const payload = await response.json().catch(() => ({ error: "Logo upload failed" }));
    if (!response.ok) {
      setError(payload.error ?? "Logo upload failed");
      return;
    }
    setToast("Logo saved");
    await refresh();
  }

  const navigation = (
    <Navigation location="/">
      <div className="nav-brand">
        <img src="/stamptag-icon.png" alt="" width={32} height={32} />
        <span>StampTag</span>
      </div>
      <Navigation.Section
        items={[
          { label: "Print labels", icon: PrintIcon, selected: view === "print", onClick: () => { setView("print"); setMobileNav(false); } },
          { label: "Barcodes", icon: BarcodeIcon, selected: view === "barcodes", onClick: () => { setView("barcodes"); setMobileNav(false); } },
          { label: "Templates", icon: NoteIcon, selected: view === "templates", onClick: () => { setView("templates"); setMobileNav(false); } },
          { label: "Plans & Usage", icon: PlanIcon, selected: view === "plan", onClick: () => { setView("plan"); setMobileNav(false); } },
          { label: signedInShop ? "Store" : "Connect Shopify", icon: ConnectIcon, selected: view === "connect", onClick: () => { setView("connect"); setMobileNav(false); } },
          { label: "How to Use", icon: QuestionCircleIcon, onClick: () => { window.location.href = "/help"; } },
        ]}
      />
    </Navigation>
  );

  return (
    <AppProvider i18n={en}>
      <div className={embedded ? "embedded-app" : undefined}>
      <Frame
        navigation={navigation}
        showMobileNavigation={mobileNav}
        onNavigationDismiss={() => setMobileNav(false)}
        topBar={
          embedded ? undefined : (
            <TopBar
              showNavigationToggle
              onNavigationToggle={() => setMobileNav((open) => !open)}
            />
          )
        }
      >
        <Page
          fullWidth
          title={
            view === "barcodes"
              ? "Barcodes"
              : view === "templates"
                ? "Templates"
                : view === "plan"
                  ? "Plans & Usage"
                  : view === "connect"
                    ? "Store"
                    : "Print labels"
          }
          subtitle={
            data
              ? data.mode === "demo"
                ? "Sample store"
                : data.mode === "setup"
                  ? "Connect a store"
                  : data.shop.domain
              : signedInShop ?? undefined
          }
          primaryAction={
            view === "print" && data?.mode !== "setup"
              ? {
                  content: printActionLabel(),
                  icon: PrintIcon,
                  loading: busy,
                  disabled: busy || labelCount === 0,
                  onAction: () => preparePdf("print"),
                }
              : undefined
          }
          secondaryActions={[
            ...(embedded ? [{ content: "Menu", onAction: () => setMobileNav(true) }] : []),
            ...(view === "print" && data?.mode !== "setup"
              ? [{ content: reprintOnly ? "Download again" : "Download PDF", disabled: busy || labelCount === 0, onAction: () => preparePdf("download") }]
              : []),
            ...(signedInShop && !embedded
              ? [
                  {
                    content: "Sign out",
                    onAction: async () => {
                      await appFetch("/api/auth/logout", { method: "POST" });
                      window.location.href = "/";
                    },
                  },
                ]
              : []),
          ]}
        >
          <div className={view === "print" ? "print-view" : undefined}>
          <BlockStack gap="400">
            {data?.mode === "demo" ? (
              <Banner tone="info" title="Sample store is ready">
                <p>
                  Northline Supply sample products are loaded for local testing only. Production never serves this shared sample store.
                </p>
              </Banner>
            ) : null}
            {data?.mode === "setup" ? (
              <Banner tone="warning" title="Connect a Shopify store">
                <p>Shopify credentials are set. Sample products stay hidden until a store installs StampTag.</p>
              </Banner>
            ) : null}
            {limitBanner ? (
              <Banner
                tone="warning"
                title={limitTitle}
                action={{ content: "Upgrade plan", onAction: managePlan }}
                onDismiss={() => setLimitBanner(null)}
              >
                <p>{limitBanner} Your current selection is unchanged.</p>
              </Banner>
            ) : null}
            {data && data.usage.remaining === 0 ? (
              <Banner tone="warning" title={data.usage.label} action={{ content: "Upgrade plan", onAction: managePlan }}>
                <p>The Free plan includes 200 labels this month. Upgrade to print more. Your selection stays as it is.</p>
              </Banner>
            ) : null}
            {view === "print" && reprintCount > 0 ? (
              <Banner
                tone="warning"
                title="Print again?"
                action={{ content: printActionLabel(), onAction: () => preparePdf("print"), loading: busy }}
              >
                <p>
                  {reprintCount} {reprintCount === 1 ? "product" : "products"} in this job {reprintCount === 1 ? "already has" : "already have"} printed
                  labels. Continue if you want to print them again. Use Printed: Not printed yet if you only want products that still need labels.
                </p>
              </Banner>
            ) : null}
            {view === "print" && missing.length ? (
              <Banner
                tone="warning"
                title={`${missing.length} ${missing.length === 1 ? "product has" : "products have"} no barcode in Shopify`}
                action={{
                  content: busy ? "Generating…" : "Generate missing barcodes",
                  onAction: () => generateBarcodes(missing.map((variant) => variant.id), "ean13"),
                }}
                secondaryAction={{ content: "Show only missing", onAction: () => setBarcodeFilter("missing") }}
              >
                <p>
                  StampTag prints the barcode saved on the Shopify variant. These products have an empty Barcode field.
                  Most of them also have no SKU, so the SKU fallback cannot fill the gap and the label preview says No barcode.
                  Generate barcodes to create a unique EAN-13 for each variant and save it back to Shopify.
                </p>
              </Banner>
            ) : null}
            {data?.duplicates.length ? (
              <Banner tone="warning" title="Duplicate barcodes in this catalog">
                <p>
                  {data.duplicates
                    .map((group) => `${group.barcode} is on ${group.variants.map((variant) => variant.sku).join(" and ")}`)
                    .join(". ")}
                  . Scanners cannot tell those variants apart until one barcode changes.
                </p>
              </Banner>
            ) : null}
            {error ? (
              <Banner
                tone="critical"
                title={error}
                action={
                  data?.catalogError
                    ? {
                        content: "Try again",
                        onAction: () => {
                          setError(null);
                          refresh().catch((err: unknown) => setError(err instanceof Error ? err.message : "Load failed"));
                        },
                      }
                    : undefined
                }
                onDismiss={() => setError(null)}
              />
            ) : null}

            {view === "print" && data?.mode !== "setup" ? (
              <div className="print-layout">
                <div className="print-main">
                  <BlockStack gap="400">
                    <Card>
                      <BlockStack gap="300">
                        <Text as="h2" variant="headingMd">
                          Choose products
                        </Text>
                        <InlineStack gap="300" wrap>
                          <Box minWidth="220px">
                            <TextField label="Search" value={query} onChange={setQuery} autoComplete="off" placeholder="Title, SKU, or barcode" />
                          </Box>
                          <Box minWidth="180px">
                            <Select
                              label="Collection"
                              options={[{ label: "All collections", value: "all" }, ...(data?.collections ?? []).map((collection) => ({ label: collection.title, value: collection.id }))]}
                              value={collectionId}
                              onChange={setCollectionId}
                            />
                          </Box>
                          <Box minWidth="220px">
                            <Select
                              label="Purchase order or transfer"
                              options={[{ label: "Select an order", value: "" }, ...orders.map((order) => ({ label: `${order.name} · ${order.supplierName}`, value: order.id }))]}
                              value={orderId}
                              onChange={loadOrder}
                              disabled={!data?.features.purchaseOrders}
                            />
                          </Box>
                          <Box minWidth="170px">
                            <Select
                              label="Printed"
                              options={[
                                { label: "All products", value: "all" },
                                { label: "Not printed yet", value: "unprinted" },
                                { label: "Already printed", value: "printed" },
                                { label: "Printed today", value: "printed-today" },
                              ]}
                              value={printFilter}
                              onChange={(value) => setPrintFilter(value as PrintFilter)}
                            />
                          </Box>
                          <Box minWidth="150px">
                            <Select
                              label="Stock"
                              options={[
                                { label: "Any stock", value: "all" },
                                { label: "In stock", value: "in-stock" },
                                { label: "Out of stock", value: "out-of-stock" },
                              ]}
                              value={stockFilter}
                              onChange={(value) => setStockFilter(value as StockFilter)}
                            />
                          </Box>
                          <Box minWidth="160px">
                            <Select
                              label="Barcode"
                              options={[
                                { label: "Any barcode", value: "all" },
                                { label: "Has barcode", value: "has-barcode" },
                                { label: "Missing barcode", value: "missing" },
                              ]}
                              value={barcodeFilter}
                              onChange={(value) => setBarcodeFilter(value as BarcodeFilter)}
                            />
                          </Box>
                          <Box minWidth="150px">
                            <Select
                              label="This job"
                              options={[
                                { label: "All matching", value: "all" },
                                { label: "Selected only", value: "selected" },
                              ]}
                              value={jobFilter}
                              onChange={(value) => setJobFilter(value as JobFilter)}
                            />
                          </Box>
                        </InlineStack>
                        <InlineStack gap="200" blockAlign="center" wrap>
                          <Text as="p" tone="subdued">
                            {visible.length} of {(data?.catalog ?? []).length} products
                            {printedTodayCount(data?.printed) > 0
                              ? ` · ${printedTodayCount(data?.printed)} printed today`
                              : ""}
                          </Text>
                          {filtersActive || query.trim() ? (
                            <Button
                              onClick={() => {
                                setQuery("");
                                setCollectionId("all");
                                setPrintFilter("all");
                                setStockFilter("all");
                                setBarcodeFilter("all");
                                setJobFilter("all");
                              }}
                            >
                              Clear filters
                            </Button>
                          ) : null}
                        </InlineStack>
                        <InlineStack gap="200" wrap>
                          <Button onClick={() => setAll(1)}>Select visible</Button>
                          <Button onClick={() => applyVisibleQuantities((variant) => (printedCount(data?.printed, variant.id) > 0 ? 0 : 1))}>
                            Select not printed
                          </Button>
                          <Button
                            onClick={() =>
                              applyVisibleQuantities((variant) => (printedCount(data?.printed, variant.id) > 0 ? 1 : 0))
                            }
                          >
                            Print again
                          </Button>
                          <Button onClick={() => setAll("stock")}>Match stock count</Button>
                          <Button onClick={matchPoQuantities}>Match PO quantity</Button>
                          <Button onClick={() => setAll(0)}>Clear visible</Button>
                        </InlineStack>
                        <Text as="p" tone="subdued">
                          Quantities start at 0. Select not printed queues products that still need labels. Print again queues products that already have printed labels, for when you want another set. After a print, quantities return to 0. {labelCount} {labelCount === 1 ? "label" : "labels"} in this job.
                        </Text>
                        <Divider />
                        <div className="variant-row variant-row-head">
                          <div className="variant-heading">
                            <Checkbox
                              label="Select all visible products"
                              labelHidden
                              checked={allVisibleSelected}
                              onChange={(checked) => setAll(checked ? 1 : 0)}
                            />
                            <Text as="span" fontWeight="semibold">
                              {visibleSelectedCount} of {visible.length} visible selected
                            </Text>
                          </div>
                        </div>
                        {visible.length === 0 ? (
                          <Text as="p" tone="subdued">
                            No products match these filters.
                          </Text>
                        ) : null}
                        <BlockStack gap="0">
                          {shown.map((variant) => (
                            <div
                              className={`variant-row${selected[variant.id] ? " is-selected" : ""}`}
                              key={variant.id}
                              onClick={() => toggleVariant(variant.id, !selected[variant.id])}
                            >
                              <div className="variant-heading">
                                <span onClick={(event) => event.stopPropagation()}>
                                  <Checkbox
                                    label={`${variant.productTitle} · ${variant.variantTitle}`}
                                    labelHidden
                                    checked={Boolean(selected[variant.id])}
                                    onChange={(checked) => toggleVariant(variant.id, checked)}
                                  />
                                </span>
                                <ProductThumb src={variant.imageUrl} title={variant.productTitle} />
                                <Text as="span">{variant.productTitle} · {variant.variantTitle}</Text>
                              </div>
                              <div className="variant-meta">
                                <Text as="span" tone="subdued">
                                  {variant.sku || "No SKU"} · {variant.barcode || "No barcode"} · stock {variant.inventoryQuantity}
                                </Text>
                                {!variant.barcode ? <Badge tone="attention">Missing barcode</Badge> : null}
                                <Badge tone={printedCount(data?.printed, variant.id) > 0 ? "success" : "info"}>
                                  {printedBadge(data?.printed?.[variant.id])}
                                </Badge>
                                {printedCount(data?.printed, variant.id) > 0 ? (
                                  <span onClick={(event) => event.stopPropagation()}>
                                    <Button
                                      size="slim"
                                      onClick={() => {
                                        setQuantities((current) => ({ ...current, [variant.id]: 1 }));
                                        setSelected((current) => ({ ...current, [variant.id]: true }));
                                      }}
                                    >
                                      Print again
                                    </Button>
                                  </span>
                                ) : null}
                              </div>
                              <Box width="88px">
                                <span onClick={(event) => event.stopPropagation()}>
                                  <TextField
                                    label="Qty"
                                    labelHidden
                                    type="number"
                                    min={0}
                                    autoComplete="off"
                                    value={String(quantities[variant.id] ?? 0)}
                                    onChange={(value) => {
                                      const quantity = Math.max(0, Math.floor(Number(value) || 0));
                                      setQuantities((current) => ({ ...current, [variant.id]: quantity }));
                                      setSelected((current) => ({ ...current, [variant.id]: quantity > 0 }));
                                    }}
                                  />
                                </span>
                              </Box>
                            </div>
                          ))}
                        </BlockStack>
                        {visible.length > shown.length ? (
                          <Button onClick={() => setVisibleCount((count) => count + 40)}>
                            {`Show more products (${shown.length} of ${visible.length})`}
                          </Button>
                        ) : visible.length > 40 ? (
                          <Text as="p" tone="subdued">
                            Showing all {visible.length} matching products.
                          </Text>
                        ) : null}
                      </BlockStack>
                    </Card>

                    <Card>
                      <BlockStack gap="300">
                        <Text as="h2" variant="headingMd">
                          CSV batch
                        </Text>
                        <Text as="p" tone="subdued">
                          Use this to set print quantities from a spreadsheet. Each line is a SKU or barcode, then the quantity. This is included on Pro.
                        </Text>
                        <TextField label="CSV" value={csvText} onChange={setCsvText} multiline={5} autoComplete="off" />
                        <InlineStack gap="200">
                          <Button onClick={uploadCsv} disabled={busy || !data?.features.csv}>
                            {data?.features.csv ? "Load CSV" : "Load CSV (Pro)"}
                          </Button>
                          <Button
                            onClick={() => {
                              const blob = new Blob([data?.mode === "shopify" ? "SKU,quantity\n" : SAMPLE_CSV], { type: "text/csv" });
                              const url = URL.createObjectURL(blob);
                              const link = document.createElement("a");
                              link.href = url;
                              link.download = "label-batch.csv";
                              link.click();
                              URL.revokeObjectURL(url);
                            }}
                          >
                            Download sample CSV
                          </Button>
                        </InlineStack>
                        {csvResult ? <Banner tone="info">{csvResult}</Banner> : null}
                      </BlockStack>
                    </Card>
                  </BlockStack>
                </div>

                <div className="designer-panel">
                  <BlockStack gap="400">
                    <Card>
                      <BlockStack gap="300">
                        <Text as="h2" variant="headingMd">
                          Label designer
                        </Text>
                        <Select
                          label="Label stock"
                          options={[
                            ...(data?.presets ?? []).map((item) => ({ label: `${item.name} · ${item.description}`, value: item.id })),
                            { label: data?.features.customDimensions ? "Custom dimensions" : "Custom dimensions (Plus)", value: "custom" },
                          ]}
                          value={presetId}
                          onChange={(value) => {
                            if (value === "custom" && !data?.features.customDimensions) {
                              setLimitTitle("Upgrade to continue");
                              setLimitBanner("Custom dimensions are included on Plus.");
                              return;
                            }
                            setPresetId(value);
                            setStartAt(1);
                          }}
                        />
                        {presetId === "custom" ? (
                          <FormLayout>
                            <Select
                              label="Units"
                              options={[
                                { label: "Inches", value: "in" },
                                { label: "Millimetres", value: "mm" },
                              ]}
                              value={custom.unit}
                              onChange={(value) => setCustom((current) => ({ ...current, unit: value as Unit }))}
                            />
                            <FormLayout.Group>
                              <TextField label="Width" type="number" autoComplete="off" value={String(custom.labelWidth)} onChange={(value) => setCustom((current) => ({ ...current, labelWidth: Number(value) }))} />
                              <TextField label="Height" type="number" autoComplete="off" value={String(custom.labelHeight)} onChange={(value) => setCustom((current) => ({ ...current, labelHeight: Number(value) }))} />
                            </FormLayout.Group>
                            <FormLayout.Group>
                              <TextField label="Top margin" type="number" autoComplete="off" value={String(custom.marginTop)} onChange={(value) => setCustom((current) => ({ ...current, marginTop: Number(value) }))} />
                              <TextField label="Left margin" type="number" autoComplete="off" value={String(custom.marginLeft)} onChange={(value) => setCustom((current) => ({ ...current, marginLeft: Number(value) }))} />
                            </FormLayout.Group>
                            <FormLayout.Group>
                              <TextField label="Columns" type="number" autoComplete="off" value={String(custom.columns)} onChange={(value) => setCustom((current) => ({ ...current, columns: Number(value) }))} />
                              <TextField label="Rows" type="number" autoComplete="off" value={String(custom.rows)} onChange={(value) => setCustom((current) => ({ ...current, rows: Number(value) }))} />
                            </FormLayout.Group>
                            <FormLayout.Group>
                              <TextField label="Horizontal gap" type="number" autoComplete="off" value={String(custom.gapX)} onChange={(value) => setCustom((current) => ({ ...current, gapX: Number(value) }))} />
                              <TextField label="Vertical gap" type="number" autoComplete="off" value={String(custom.gapY)} onChange={(value) => setCustom((current) => ({ ...current, gapY: Number(value) }))} />
                            </FormLayout.Group>
                          </FormLayout>
                        ) : null}
                        <Checkbox label="Title" checked={design.showTitle} onChange={(checked) => setDesign((current) => ({ ...current, showTitle: checked }))} />
                        <Checkbox label="Variant" checked={design.showVariant} onChange={(checked) => setDesign((current) => ({ ...current, showVariant: checked }))} />
                        <Checkbox label="SKU" checked={design.showSku} onChange={(checked) => setDesign((current) => ({ ...current, showSku: checked }))} />
                        <Checkbox label="Price" checked={design.showPrice} onChange={(checked) => setDesign((current) => ({ ...current, showPrice: checked }))} />
                        <Checkbox
                          label={data?.features.compareAt ? "Compare-at price" : "Compare-at price (Pro)"}
                          checked={Boolean(data?.features.compareAt && design.showCompareAt)}
                          disabled={!data?.features.compareAt}
                          onChange={(checked) => setDesign((current) => ({ ...current, showCompareAt: checked }))}
                        />
                        <Checkbox label="Barcode" checked={design.showBarcode} onChange={(checked) => setDesign((current) => ({ ...current, showBarcode: checked }))} />
                        <Checkbox label="Human-readable barcode text" checked={design.showBarcodeText} onChange={(checked) => setDesign((current) => ({ ...current, showBarcodeText: checked }))} />
                        <Checkbox
                          label="Use SKU as Code-128 barcode when barcode is missing"
                          checked={design.useSkuBarcode !== false}
                          onChange={(checked) => setDesign((current) => ({ ...current, useSkuBarcode: checked }))}
                        />
                        <Checkbox
                          label="Label outline"
                          checked={design.showOutline === true}
                          onChange={(checked) => setDesign((current) => ({ ...current, showOutline: checked }))}
                        />
                        <TextField
                          label="Font size"
                          type="number"
                          autoComplete="off"
                          value={String(design.fontSize)}
                          onChange={(value) => setDesign((current) => ({ ...current, fontSize: Number(value) || 8 }))}
                        />
                        <Select
                          label="Barcode format"
                          options={[
                            { label: "CODE128", value: "code128" },
                            { label: "EAN-13", value: "ean13" },
                            { label: "UPC-A", value: "upca" },
                          ]}
                          value={design.barcodeFormat}
                          onChange={(value) => setDesign((current) => ({ ...current, barcodeFormat: value as BarcodeFormat }))}
                        />
                        <LabelPreview
                          variant={previewVariant}
                          design={design}
                          currency={data?.shop.currency ?? "USD"}
                          widthIn={layout?.labelWidthIn ?? 2.625}
                          heightIn={layout?.labelHeightIn ?? 1}
                        />
                        <Text as="p" tone="subdued">
                          Print the PDF at 100% scale. Turn off fit-to-page so the millimetre layout stays exact.
                        </Text>
                      </BlockStack>
                    </Card>

                    {layout && layout.kind === "sheet" ? (
                      <Card>
                        <BlockStack gap="300">
                          <Text as="h2" variant="headingMd">
                            Start at sticker {startAt}
                          </Text>
                          <Text as="p" tone="subdued">
                            Leave this on sticker 1 for a new sheet. Change it only when the first stickers are already used. Earlier positions stay blank, which is why a start at the last sticker prints one label in the corner.
                          </Text>
                          {startAt > 1 ? (
                            <Banner tone="warning" title={`Printing starts at sticker ${startAt}`}>
                              <p>
                                The first {startAt - 1} stickers will be blank. Use sticker 1 unless this sheet is already partly used.
                              </p>
                            </Banner>
                          ) : null}
                          <Button onClick={() => setStartAt(1)} disabled={startAt === 1}>
                            Start at sticker 1
                          </Button>
                          <SheetPicker columns={layout.columns} rows={layout.rows} startAt={startAt} onChange={setStartAt} />
                        </BlockStack>
                      </Card>
                    ) : null}
                  </BlockStack>
                </div>
              </div>
            ) : null}

            {view === "barcodes" ? (
              <Card>
                <BlockStack gap="300">
                  <Text as="h2" variant="headingMd">
                    Generate missing barcodes
                  </Text>
                  <Text as="p">
                    {missing.length} variants have no barcode. Existing barcodes stay unchanged unless you opt in to overwrite them. A catalog-wide duplicate check runs after every generation.
                  </Text>
                  <Select
                    label="Format"
                    options={[
                      { label: "EAN-13", value: "ean13" },
                      { label: "UPC-A", value: "upca" },
                      { label: "CODE128 from SKU", value: "code128" },
                    ]}
                    value={genFormat}
                    onChange={(value) => setGenFormat(value as BarcodeFormat)}
                  />
                  <Checkbox label="Overwrite existing barcodes" checked={overwrite} onChange={setOverwrite} />
                  <InlineStack gap="300" wrap>
                    <Box minWidth="220px">
                      <TextField
                        label="Search"
                        value={barcodeQuery}
                        onChange={setBarcodeQuery}
                        autoComplete="off"
                        placeholder="Title, SKU, or barcode"
                      />
                    </Box>
                    <Box minWidth="180px">
                      <Select
                        label="Barcode"
                        options={[
                          { label: "All products", value: "all" },
                          { label: "Missing barcode", value: "missing" },
                          { label: "Has barcode", value: "has-barcode" },
                        ]}
                        value={barcodeListFilter}
                        onChange={(value) => setBarcodeListFilter(value as BarcodeFilter)}
                      />
                    </Box>
                  </InlineStack>
                  <Text as="p" tone="subdued">
                    {barcodeRows.length} of {(data?.catalog ?? []).length} products
                  </Text>
                  <Button variant="primary" onClick={() => generateBarcodes()} loading={busy}>
                    Generate for selected, or all missing
                  </Button>
                  {data?.duplicates.map((group) => (
                    <Banner key={group.barcode} tone="warning" title={`Duplicate ${group.barcode}`}>
                      <p>{group.variants.map((variant) => `${variant.productTitle} ${variant.variantTitle} (${variant.sku})`).join(" · ")}</p>
                    </Banner>
                  ))}
                  <BlockStack gap="100">
                    {barcodeRows.length === 0 ? (
                      <Text as="p" tone="subdued">
                        No products match these filters.
                      </Text>
                    ) : null}
                    {barcodeRows.map((variant) => (
                      <div className="barcode-row" key={variant.id}>
                        <ProductThumb src={variant.imageUrl} title={variant.productTitle} />
                        <Text as="span">
                          {variant.productTitle} · {variant.variantTitle}
                        </Text>
                        <Text as="span" tone="subdued">
                          {variant.sku || "No SKU"} · {variant.barcode || "No barcode"}
                        </Text>
                      </div>
                    ))}
                  </BlockStack>
                </BlockStack>
              </Card>
            ) : null}

            {view === "templates" ? (
              <Card>
                <BlockStack gap="300">
                  <Text as="h2" variant="headingMd">
                    Saved templates
                  </Text>
                  <Text as="p" tone="subdued">
                    A template saves the current label design, such as Avery size, which fields show, and barcode format, so you can reuse it later. Saving templates is included on Pro. Team templates, custom sizes, and logo upload are included on Plus.
                  </Text>
                  <InlineStack gap="200">
                    <Box minWidth="220px">
                      <TextField label="Template name" value={templateName} onChange={setTemplateName} autoComplete="off" />
                    </Box>
                    <Button variant="primary" onClick={saveTemplate} disabled={!data?.features.templates}>
                      {!data?.features.templates
                        ? "Saved templates need Pro"
                        : editingTemplateId
                          ? "Update template"
                          : "Save current design"}
                    </Button>
                  </InlineStack>
                  {(data?.templates ?? []).map((template) => (
                    <InlineStack key={template.id} align="space-between" blockAlign="center">
                      <Text as="span">
                        {template.name} {template.isDefault ? "· Default" : ""}
                      </Text>
                      <InlineStack gap="200">
                        <Button onClick={() => {
                          setDesign({ ...DEFAULT_DESIGN, ...template.config });
                          if (template.config.presetId) setPresetId(template.config.presetId);
                          setStartAt(1);
                          setView("print");
                        }}>
                          Use
                        </Button>
                        <Button onClick={() => {
                          setDesign({ ...DEFAULT_DESIGN, ...template.config });
                          if (template.config.presetId) setPresetId(template.config.presetId);
                          setStartAt(1);
                          setTemplateName(template.name);
                          setEditingTemplateId(template.id);
                          setToast("Template loaded. Change the design, then save to update it.");
                        }}>
                          Edit
                        </Button>
                        <Button onClick={() => templateAction(template.id, "default")}>Set default</Button>
                        <Button onClick={() => templateAction(template.id, "duplicate")}>Duplicate</Button>
                        <Button
                          onClick={() => {
                            const name = window.prompt("Rename template", template.name);
                            if (name) renameTemplate(template.id, name);
                          }}
                        >
                          Rename
                        </Button>
                        <Button tone="critical" onClick={() => templateAction(template.id, "delete")}>
                          Delete
                        </Button>
                      </InlineStack>
                    </InlineStack>
                  ))}
                </BlockStack>
              </Card>
            ) : null}

            {view === "plan" && data ? (
              <BlockStack gap="400">
                <Card>
                  <BlockStack gap="300">
                    <Text as="h2" variant="headingMd">
                      Plans & Usage
                    </Text>
                    <Text as="p" variant="headingLg">
                      {data.usage.label}
                    </Text>
                    <Text as="p" tone="subdued">
                      Usage is stored for this shop and resets at the start of each month. The counter increases when a printable PDF is generated. Current plan: {data.plans[data.plan]?.name ?? data.plan}.
                    </Text>
                    <InlineStack gap="200">
                      <Button variant="primary" onClick={managePlan}>
                        {data.mode === "shopify" ? "Manage plan" : "Upgrade / Manage Plan"}
                      </Button>
                    </InlineStack>
                    {data.mode === "demo" ? (
                      <BlockStack gap="200">
                        <Text as="p">Demo plan switcher. Choose a plan to test gating and the 200-label Free limit.</Text>
                        <InlineStack gap="200">
                          <Button pressed={data.plan === "free"} onClick={() => setDemoPlan("free")}>Free</Button>
                          <Button pressed={data.plan === "pro"} onClick={() => setDemoPlan("pro")}>Pro</Button>
                          <Button pressed={data.plan === "plus"} onClick={() => setDemoPlan("plus")}>Plus</Button>
                        </InlineStack>
                      </BlockStack>
                    ) : (
                      <Text as="p" tone="subdued">
                        Live stores change plans on Shopify Managed Pricing.
                      </Text>
                    )}
                  </BlockStack>
                </Card>
                <div className="plan-grid">
                  {(["free", "pro", "plus"] as PlanId[]).map((planId) => {
                    const plan = data.plans[planId];
                    return (
                      <Card key={planId}>
                        <BlockStack gap="200">
                          <InlineStack align="space-between">
                            <Text as="h3" variant="headingMd">{plan.name}</Text>
                            {data.plan === planId ? <Badge tone="success">Current</Badge> : null}
                          </InlineStack>
                          <Text as="p" variant="headingLg">{plan.priceLabel}</Text>
                          {plan.features.map((feature) => (
                            <Text as="p" key={feature}>{feature}</Text>
                          ))}
                        </BlockStack>
                      </Card>
                    );
                  })}
                </div>
                {data.features.logo ? (
                  <Card>
                    <BlockStack gap="200">
                      <Text as="h3" variant="headingMd">Logo</Text>
                      <Text as="p" tone="subdued">PNG or JPEG, up to 200 KB. Printed on Plus labels.</Text>
                      <input
                        type="file"
                        accept="image/png,image/jpeg"
                        onChange={(event) => uploadLogo(event.target.files?.[0])}
                      />
                      {data.hasLogo ? (
                        // Logo is served by this app for the current shop.
                        // eslint-disable-next-line @next/next/no-img-element
                        logoUrl ? <img src={logoUrl} alt="Store logo" style={{ maxHeight: 48 }} /> : null
                      ) : null}
                    </BlockStack>
                  </Card>
                ) : null}
              </BlockStack>
            ) : null}

            {view === "connect" ? (
              <Card>
                <BlockStack gap="300">
                  {signedInShop ? (
                    <>
                      <Text as="h2" variant="headingMd">
                        Connected to Shopify
                      </Text>
                      <Text as="p">
                        {signedInShop} is already connected. Installing StampTag signs the store in, so there is no second connect step. Open Print labels to choose products and print.
                      </Text>
                      <Button variant="primary" onClick={() => setView("print")}>
                        Open Print labels
                      </Button>
                    </>
                  ) : (
                    <>
                      <Text as="h2" variant="headingMd">
                        {data ? "Connect to Shopify" : "Loading the store connection"}
                      </Text>
                      <Text as="p">
                        {data
                          ? "This local sample store is for testing only. Connect a Shopify store to print labels from a real catalog."
                          : "StampTag is checking whether this store is signed in."}
                      </Text>
                      {data ? (
                        <Button variant="primary" onClick={() => setConnectOpen(true)}>
                          Connect a store
                        </Button>
                      ) : null}
                    </>
                  )}
                </BlockStack>
              </Card>
            ) : null}
            <SiteFooter />
          </BlockStack>
          </div>
        </Page>
        <Modal
          open={connectOpen}
          onClose={() => setConnectOpen(false)}
          title="Connect to Shopify"
          primaryAction={{
            content: "Continue to Shopify",
            onAction: () => {
              window.location.href = `/api/auth?shop=${encodeURIComponent(shopDomain.trim().toLowerCase())}`;
            },
          }}
          secondaryActions={[{ content: "Cancel", onAction: () => setConnectOpen(false) }]}
        >
          <Modal.Section>
            <BlockStack gap="300">
              <Text as="p">
                {data?.shopifyConfigured
                  ? "Enter the myshopify.com domain. Shopify will ask the merchant to approve the app."
                  : "Shopify credentials are not set yet, so this stays on the local sample store."}
              </Text>
              <TextField label="Shop domain" value={shopDomain} onChange={setShopDomain} autoComplete="off" placeholder="northline-supply.myshopify.com" />
            </BlockStack>
          </Modal.Section>
        </Modal>
        {toast ? <Toast content={toast} onDismiss={() => setToast(null)} /> : null}
      </Frame>
      </div>
    </AppProvider>
  );
}
