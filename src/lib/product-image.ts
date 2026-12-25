export function shopifyThumbnailUrl(url: string | null | undefined): string | null {
  const value = url?.trim() ?? "";
  if (!value) return null;
  if (value.startsWith("/")) return value;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (!parsed.searchParams.has("width")) parsed.searchParams.set("width", "80");
    if (!parsed.searchParams.has("height")) parsed.searchParams.set("height", "80");
    return parsed.toString();
  } catch {
    return null;
  }
}

export function resolveVariantImageUrl(input: {
  variantImageUrl?: string | null;
  variantMediaUrl?: string | null;
  featuredMediaUrl?: string | null;
  featuredImageUrl?: string | null;
}): string | null {
  return shopifyThumbnailUrl(
    input.variantImageUrl || input.variantMediaUrl || input.featuredMediaUrl || input.featuredImageUrl || null,
  );
}
