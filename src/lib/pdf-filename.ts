export type FilenameItem = {
  barcode?: string | null;
  sku?: string | null;
};

const STAMP_PATTERN = /^(\d{4})-(\d{2})-(\d{2}) (\d{2})-(\d{2})$/;
const UNSAFE_FILENAME_CHARS = /[<>:"/\\|?*\u0000-\u001f\u007f]/g;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatPdfTimestamp(date: Date, timeZone: "local" | "utc" = "local"): string {
  const year = timeZone === "utc" ? date.getUTCFullYear() : date.getFullYear();
  const month = (timeZone === "utc" ? date.getUTCMonth() : date.getMonth()) + 1;
  const day = timeZone === "utc" ? date.getUTCDate() : date.getDate();
  const hour = timeZone === "utc" ? date.getUTCHours() : date.getHours();
  const minute = timeZone === "utc" ? date.getUTCMinutes() : date.getMinutes();
  return `${year}-${pad(month)}-${pad(day)} ${pad(hour)}-${pad(minute)}`;
}

export function isPdfTimestamp(value: string): boolean {
  const match = STAMP_PATTERN.exec(value);
  if (!match) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  return month >= 1 && month <= 12 && day >= 1 && day <= 31 && hour <= 23 && minute <= 59;
}

export function resolvePdfTimestamp(
  input: { downloadedAt?: unknown; timezoneOffsetMinutes?: unknown },
  now = new Date(),
): string {
  if (typeof input.downloadedAt === "string") {
    const stamp = input.downloadedAt.trim();
    if (isPdfTimestamp(stamp)) return stamp;
  }
  const offset = Number(input.timezoneOffsetMinutes);
  if (Number.isFinite(offset) && offset >= -14 * 60 && offset <= 14 * 60) {
    return formatPdfTimestamp(new Date(now.getTime() - offset * 60_000), "utc");
  }
  return formatPdfTimestamp(now, "utc");
}

export function sanitizeFilenamePart(value: string): string {
  return value
    .replace(UNSAFE_FILENAME_CHARS, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[. ]+|[. ]+$/g, "")
    .slice(0, 80);
}

function leadFor(item: FilenameItem | undefined): string {
  const barcode = sanitizeFilenamePart(item?.barcode?.trim() ?? "");
  if (barcode) return barcode;
  const sku = sanitizeFilenamePart(item?.sku?.trim() ?? "");
  if (sku) return sku;
  return "labels";
}

export function labelPdfFilename(items: FilenameItem[], stamp: string): string {
  const distinct = items.length;
  const lead = leadFor(items[0]);
  const batch = distinct > 1 ? ` +${distinct - 1} more` : "";
  const safeStamp = isPdfTimestamp(stamp) ? stamp : formatPdfTimestamp(new Date(), "utc");
  return `${lead}${batch} (${safeStamp}).pdf`;
}

function asciiFilename(filename: string): string {
  return filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
}

function encodeRfc5987(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

export function pdfContentDisposition(filename: string): string {
  return `attachment; filename="${asciiFilename(filename)}"; filename*=UTF-8''${encodeRfc5987(filename)}`;
}

export function filenameFromContentDisposition(header: string | null): string | null {
  if (!header) return null;
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (encoded?.[1]) {
    try {
      return decodeURIComponent(encoded[1].trim());
    } catch {
      // Fall through to the plain filename when the encoded value is malformed.
    }
  }
  const quoted = /filename="([^"]+)"/i.exec(header);
  if (quoted?.[1]) return quoted[1];
  const bare = /filename=([^;]+)/i.exec(header);
  return bare?.[1]?.trim() || null;
}
