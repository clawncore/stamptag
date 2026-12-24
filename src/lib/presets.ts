import type { LabelPreset, SheetLayout, Unit } from "./types";
import { toInches } from "./units";

function sheet(partial: Omit<LabelPreset, "kind" | "pageWidthIn" | "pageHeightIn">): LabelPreset {
  return {
    kind: "sheet",
    pageWidthIn: 8.5,
    pageHeightIn: 11,
    ...partial,
  };
}

function roll(
  partial: Omit<LabelPreset, "kind" | "pageWidthIn" | "pageHeightIn" | "columns" | "rows" | "marginTopIn" | "marginLeftIn" | "pitchXIn" | "pitchYIn">,
): LabelPreset {
  return {
    kind: "roll",
    pageWidthIn: partial.labelWidthIn,
    pageHeightIn: partial.labelHeightIn,
    columns: 1,
    rows: 1,
    marginTopIn: 0,
    marginLeftIn: 0,
    pitchXIn: partial.labelWidthIn,
    pitchYIn: partial.labelHeightIn,
    ...partial,
  };
}

export const PRESETS: LabelPreset[] = [
  sheet({
    id: "avery-5160",
    name: "Avery 5160",
    group: "avery",
    description: "30-up · 2.625\" × 1\"",
    labelWidthIn: 2.625,
    labelHeightIn: 1,
    columns: 3,
    rows: 10,
    marginTopIn: 0.5,
    marginLeftIn: 0.1875,
    pitchXIn: 2.75,
    pitchYIn: 1,
  }),
  sheet({
    id: "avery-5167",
    name: "Avery 5167",
    group: "avery",
    description: "80-up · 1.75\" × 0.5\"",
    labelWidthIn: 1.75,
    labelHeightIn: 0.5,
    columns: 4,
    rows: 20,
    marginTopIn: 0.5,
    marginLeftIn: 0.3,
    pitchXIn: 2.05,
    pitchYIn: 0.5,
  }),
  sheet({
    id: "avery-5163",
    name: "Avery 5163",
    group: "avery",
    description: "10-up · 4\" × 2\"",
    labelWidthIn: 4,
    labelHeightIn: 2,
    columns: 2,
    rows: 5,
    marginTopIn: 0.5,
    marginLeftIn: 0.15625,
    pitchXIn: 4.1875,
    pitchYIn: 2,
  }),
  roll({
    id: "dymo-30252",
    name: "DYMO 30252",
    group: "thermal",
    description: "3.5\" × 1.125\" address roll",
    labelWidthIn: 3.5,
    labelHeightIn: 1.125,
  }),
  roll({
    id: "dymo-30334",
    name: "DYMO 30334",
    group: "thermal",
    description: "2.25\" × 1.25\" multipurpose",
    labelWidthIn: 2.25,
    labelHeightIn: 1.25,
  }),
  roll({
    id: "zebra-2x1",
    name: "Zebra 2\" × 1\"",
    group: "thermal",
    description: "2\" × 1\" thermal",
    labelWidthIn: 2,
    labelHeightIn: 1,
  }),
  roll({
    id: "zebra-225x125",
    name: "Zebra 2.25\" × 1.25\"",
    group: "thermal",
    description: "2.25\" × 1.25\" thermal",
    labelWidthIn: 2.25,
    labelHeightIn: 1.25,
  }),
  roll({
    id: "brother-dk-1201",
    name: "Brother DK-1201",
    group: "thermal",
    description: "3.543\" × 1.142\" (90 × 29 mm)",
    labelWidthIn: 90 / 25.4,
    labelHeightIn: 29 / 25.4,
  }),
];

export function getPreset(id: string): LabelPreset | undefined {
  return PRESETS.find((preset) => preset.id === id);
}

export type CustomLayoutInput = {
  unit: Unit;
  labelWidth: number;
  labelHeight: number;
  marginTop: number;
  marginLeft: number;
  columns: number;
  rows: number;
  gapX: number;
  gapY: number;
  pageWidth?: number;
  pageHeight?: number;
};

export function customLayout(input: CustomLayoutInput): SheetLayout {
  const labelWidthIn = toInches(input.labelWidth, input.unit);
  const labelHeightIn = toInches(input.labelHeight, input.unit);
  const marginTopIn = toInches(input.marginTop, input.unit);
  const marginLeftIn = toInches(input.marginLeft, input.unit);
  const gapXIn = toInches(input.gapX, input.unit);
  const gapYIn = toInches(input.gapY, input.unit);
  const columns = Math.max(1, Math.floor(input.columns));
  const rows = Math.max(1, Math.floor(input.rows));
  const roll = columns === 1 && rows === 1 && marginTopIn === 0 && marginLeftIn === 0;
  const pageWidthIn = input.pageWidth
    ? toInches(input.pageWidth, input.unit)
    : roll
      ? labelWidthIn
      : marginLeftIn * 2 + columns * labelWidthIn + (columns - 1) * gapXIn;
  const pageHeightIn = input.pageHeight
    ? toInches(input.pageHeight, input.unit)
    : roll
      ? labelHeightIn
      : marginTopIn * 2 + rows * labelHeightIn + (rows - 1) * gapYIn;

  return {
    kind: roll ? "roll" : "sheet",
    pageWidthIn,
    pageHeightIn,
    labelWidthIn,
    labelHeightIn,
    columns,
    rows,
    marginTopIn,
    marginLeftIn,
    pitchXIn: labelWidthIn + gapXIn,
    pitchYIn: labelHeightIn + gapYIn,
  };
}

export function labelsPerPage(layout: SheetLayout): number {
  return layout.columns * layout.rows;
}
