export type PrintedRecord = {
  labelsPrinted: number;
  lastPrintedAt: string;
};

export function printedCount(printed: Record<string, PrintedRecord> | undefined, variantId: string): number {
  return printed?.[variantId]?.labelsPrinted ?? 0;
}

export function reprintProductCount(
  quantities: Record<string, number>,
  printed: Record<string, PrintedRecord> | undefined,
): number {
  return Object.entries(quantities).filter(([variantId, quantity]) => quantity > 0 && printedCount(printed, variantId) > 0)
    .length;
}

export function printedBadge(record: PrintedRecord | undefined): string {
  if (!record || record.labelsPrinted <= 0) return "Not printed";
  const when = new Date(record.lastPrintedAt);
  if (Number.isNaN(when.getTime())) return `Printed ${record.labelsPrinted}`;
  const date = when.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return `Printed ${record.labelsPrinted} · ${date}`;
}
