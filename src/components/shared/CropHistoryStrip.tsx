// Crop history strip: one block per year in the crop colours, the year below.
// A year with two crops ("wheat/soybean") is split in two, in planting order.

import { CropLegend } from "@/components/shared/CropSwatch";
import { CROP_STYLES, WHITE_TEXT_FILLS, cropLabel, historyParts, type CropKind } from "@/components/shared/crops";

/** Two crops share one year's block, so each gets a short whole word, never a cut-off one. */
function shortLabel(name: string): string {
  if (/soy/i.test(name)) return "Soy";
  return cropLabel(name.split(" ").pop() ?? name);
}

export function CropHistoryStrip({
  history,
  legend = true,
  className = "",
}: {
  history: readonly { year: number; crop: string }[];
  legend?: boolean;
  className?: string;
}) {
  if (history.length === 0) return null;
  const years = [...history].sort((a, b) => a.year - b.year);
  const kinds = new Set<CropKind>();
  const rows = years.map((y) => {
    const parts = historyParts(y.crop);
    parts.forEach((p) => p.kind && kinds.add(p.kind));
    return { ...y, parts };
  });

  return (
    <div className={className}>
      <ol className="flex gap-1" aria-label="Crop grown each year">
        {rows.map((row) => (
          <li key={row.year} className="min-w-0 flex-1">
            <div
              className="flex h-14 overflow-hidden rounded-lg border border-line"
              title={`${row.year}: ${row.parts.map((p) => p.name).join(", then ")}`}
            >
              {row.parts.map((p, i) => {
                const style = p.kind ? CROP_STYLES[p.kind] : null;
                return (
                  <div
                    key={i}
                    className={`flex min-w-0 flex-1 items-end px-1.5 pb-1 text-[11px] font-medium leading-tight ${
                      style ? style.fillClass : "bg-paper"
                    } ${p.kind && WHITE_TEXT_FILLS.has(p.kind) ? "text-paper" : "text-loam"}`}
                  >
                    <span className="truncate">{row.parts.length === 1 ? cropLabel(p.name) : shortLabel(p.name)}</span>
                  </div>
                );
              })}
            </div>
            <p className="figure mt-1.5 text-center text-[13px] text-muted">{row.year}</p>
            <span className="sr-only">{row.parts.map((p) => p.name).join(", then ")}</span>
          </li>
        ))}
      </ol>
      {legend ? <CropLegend kinds={[...kinds]} className="mt-3" /> : null}
    </div>
  );
}
