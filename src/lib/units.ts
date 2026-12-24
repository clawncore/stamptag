export const PT_PER_INCH = 72;
export const MM_PER_INCH = 25.4;

export function inchesToPt(inches: number): number {
  return inches * PT_PER_INCH;
}

export function mmToPt(mm: number): number {
  return (mm / MM_PER_INCH) * PT_PER_INCH;
}

export function toInches(value: number, unit: "in" | "mm"): number {
  return unit === "mm" ? value / MM_PER_INCH : value;
}

export function roundPt(value: number): number {
  return Math.round(value * 1000) / 1000;
}
