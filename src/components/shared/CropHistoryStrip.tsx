// Crop history strip: one block per year in the crop colours, the year below.
// A year with two crops ("wheat/soybean") is split in two, in planting order. Each half is too narrow
// for a word, so a split year is two plain colour blocks with no text; the legend, the title and the
// screen-reader line name both crops.
// Crop colours are the fixed crop-* tokens (CROP_STYLES) and bare soil is the hatch; labels and
// years are set in Geist Mono.
// A client component only to read the language; its props are plain data, so Server Components render it as before.

"use client";

import { CropLegend } from "@/components/shared/CropSwatch";
import { CROP_STYLES, WHITE_TEXT_FILLS, cropLabel, cropName, historyParts, type CropKind } from "@/components/shared/crops";
import { useLocale, useT } from "@/lib/i18n/client";

export function CropHistoryStrip({
  history,
  legend = true,
  className = "",
}: {
  history: readonly { year: number; crop: string }[];
  legend?: boolean;
  className?: string;
}) {
  const t = useT();
  const locale = useLocale();
  if (history.length === 0) return null;
  const then = t("shared.crop.then");
  const years = [...history].sort((a, b) => a.year - b.year);
  const kinds = new Set<CropKind>();
  const rows = years.map((y) => {
    const parts = historyParts(y.crop);
    parts.forEach((p) => p.kind && kinds.add(p.kind));
    return { ...y, parts };
  });

  return (
    <div className={className}>
      {/* On a phone the years keep a readable width and the strip scrolls sideways in its own box. */}
      <div className="relative -mx-1 overflow-x-auto px-1 pb-1 scroll-fade-x">
      <ol className="flex gap-1" aria-label={t("shared.history.perYear")} style={{ minWidth: `${rows.length * 3.5}rem` }}>
        {rows.map((row) => (
          <li key={row.year} className="min-w-0 flex-1">
            <div
              className="flex h-16 overflow-hidden rounded-lg border border-line"
              title={`${row.year}: ${row.parts.map((p) => cropName(p.name, locale)).join(then)}`}
            >
              {row.parts.map((p, i) => {
                const style = p.kind ? CROP_STYLES[p.kind] : null;
                const fill = style ? style.fillClass : "bg-paper";
                // A year with two crops is a pair of plain colour blocks: no room for a label.
                if (row.parts.length > 1) return <div key={i} className={`min-w-0 flex-1 ${fill}`} />;
                // Loam text on the double-crop soybean and sorghum fills is only about 3.7:1, so the label
                // sits on a paper chip (about 16:1) on every fill (the cover-crop stripe too, so the stripe never
                // runs under letters). Bare soil is the hatch and its label sits on the chip too.
                const chip = p.kind !== null && !WHITE_TEXT_FILLS.has(p.kind);
                return (
                  <div
                    key={i}
                    className={`flex min-w-0 flex-1 items-end px-1.5 pb-1 font-mono text-[12px] leading-tight tracking-tight ${fill} ${p.kind && WHITE_TEXT_FILLS.has(p.kind) ? "text-paper" : "text-loam"}`}
                  >
                    <span className={chip ? "truncate rounded-[4px] bg-paper px-1 py-px text-loam" : "truncate"}>
                      {cropLabel(p.name, locale)}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="figure mt-2 text-center text-[12px] leading-none text-muted">{row.year}</p>
            <span className="sr-only">{row.parts.map((p) => cropName(p.name, locale)).join(then)}</span>
          </li>
        ))}
      </ol>
      </div>
      {legend ? <CropLegend kinds={[...kinds]} className="mt-3" /> : null}
    </div>
  );
}
