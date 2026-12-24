import type { SheetLayout } from "./types";
import { inchesToPt } from "./units";
import { labelsPerPage } from "./presets";

export type PlacedLabel = {
  pageIndex: number;
  slot: number;
  column: number;
  row: number;
  xPt: number;
  yPt: number;
  widthPt: number;
  heightPt: number;
};

export function clampStartAt(startAt: number, layout: SheetLayout): number {
  const perPage = labelsPerPage(layout);
  if (!Number.isFinite(startAt)) return 1;
  const rounded = Math.floor(startAt);
  if (rounded < 1) return 1;
  if (rounded > perPage) return perPage;
  return rounded;
}

/**
 * Place `count` labels starting at 1-based sticker `startAt`.
 * Skipped stickers before the start position stay blank so a partial sheet is not wasted.
 */
export function placeLabels(count: number, startAt: number, layout: SheetLayout): PlacedLabel[] {
  const perPage = labelsPerPage(layout);
  const start = clampStartAt(startAt, layout);
  const placed: PlacedLabel[] = [];
  const widthPt = inchesToPt(layout.labelWidthIn);
  const heightPt = inchesToPt(layout.labelHeightIn);
  const pageHeightPt = inchesToPt(layout.pageHeightIn);

  for (let i = 0; i < count; i += 1) {
    const absolute = start - 1 + i;
    const pageIndex = Math.floor(absolute / perPage);
    const slot = absolute % perPage;
    const column = slot % layout.columns;
    const row = Math.floor(slot / layout.columns);
    const xPt = inchesToPt(layout.marginLeftIn + column * layout.pitchXIn);
    const topPt = inchesToPt(layout.marginTopIn + row * layout.pitchYIn);
    const yPt = pageHeightPt - topPt - heightPt;
    placed.push({ pageIndex, slot: slot + 1, column, row, xPt, yPt, widthPt, heightPt });
  }

  return placed;
}

export function pageCountFor(count: number, startAt: number, layout: SheetLayout): number {
  if (count <= 0) return 0;
  const placed = placeLabels(count, startAt, layout);
  return placed[placed.length - 1].pageIndex + 1;
}
