"use client";

export function SheetPicker({
  columns,
  rows,
  startAt,
  onChange,
}: {
  columns: number;
  rows: number;
  startAt: number;
  onChange: (slot: number) => void;
}) {
  const total = columns * rows;
  return (
    <div
      className="sheet-grid"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      role="grid"
      aria-label="Starting sticker position"
    >
      {Array.from({ length: total }, (_, index) => {
        const slot = index + 1;
        const used = slot < startAt;
        return (
          <button
            key={slot}
            type="button"
            className={`sheet-cell${used ? " used" : ""}${slot === startAt ? " start" : ""}`}
            onClick={() => onChange(slot)}
            aria-label={`Start at sticker ${slot}`}
          >
            {slot}
          </button>
        );
      })}
    </div>
  );
}
