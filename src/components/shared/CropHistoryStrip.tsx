// Crop history strip: one block per year in the crop colours, the year below.
// A year with two crops ("wheat/soybean") is split in two, in planting order.
// Crop colours are the fixed crop-* tokens (CROP_STYLES) and bare soil is the hatch; labels and
// years are set in Geist Mono.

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
              className="flex h-16 overflow-hidden rounded-lg border border-line"
              title={`${row.year}: ${row.parts.map((p) => p.name).join(", then ")}`}
            >
              {row.parts.map((p, i) => {
                const style = p.kind ? CROP_STYLES[p.kind] : null;
                // Loam text on the double-crop soybean and sorghum fills is only about 3.7:1, so the label
                // sits on a paper chip (about 16:1) on every fill except cover, which keeps its white text.
                // Bare soil is the hatch and its label sits on the chip too, so the hatch never runs under letters.
                const chip = p.kind !== null && !WHITE_TEXT_FILLS.has(p.kind);
                // A split block is narrow: trim its padding and type so the whole word still has room.
                const split = row.parts.length > 1;
                return (
                  <div
                    key={i}
                    className={`flex min-w-0 flex-1 items-end pb-1 font-mono leading-tight tracking-tight ${
                      split ? "px-1 text-[11px]" : "px-1.5 text-[12px]"
                    } ${style ? style.fillClass : "bg-paper"} ${p.kind && WHITE_TEXT_FILLS.has(p.kind) ? "text-paper" : "text-loam"}`}
                  >
                    <span className={chip ? `truncate rounded-[4px] bg-paper py-px text-loam ${split ? "px-[3px]" : "px-1"}` : "truncate"}>
                      {split ? shortLabel(p.name) : cropLabel(p.name)}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="figure mt-2 text-center text-[12px] leading-none text-muted">{row.year}</p>
            <span className="sr-only">{row.parts.map((p) => p.name).join(", then ")}</span>
          </li>
        ))}
      </ol>
      {legend ? <CropLegend kinds={[...kinds]} className="mt-3" /> : null}
    </div>
  );
}
