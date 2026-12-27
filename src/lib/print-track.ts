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

export function printedTodayCount(printed: Record<string, PrintedRecord> | undefined, day = new Date()): number {
  return Object.values(printed ?? {}).filter((record) => {
    if (record.labelsPrinted <= 0) return false;
    const when = new Date(record.lastPrintedAt);
    return (
      !Number.isNaN(when.getTime()) &&
      when.getFullYear() === day.getFullYear() &&
      when.getMonth() === day.getMonth() &&
      when.getDate() === day.getDate()
    );
  }).length;
}

export function reprintConfirmMessage(reprintCount: number): string {
  const products = reprintCount === 1 ? "1 product" : `${reprintCount} products`;
  const verb = reprintCount === 1 ? "has" : "have";
  return `Print again? ${products} in this job already ${verb} printed labels. Continue if you want to print them again.`;
}

export function printedBadge(record: PrintedRecord | undefined): string {
  if (!record || record.labelsPrinted <= 0) return "Not printed";
  const when = new Date(record.lastPrintedAt);
  if (Number.isNaN(when.getTime())) return `Printed ${record.labelsPrinted}`;
  const date = when.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return `Printed ${record.labelsPrinted} · ${date}`;
}
