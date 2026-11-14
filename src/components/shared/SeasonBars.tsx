// Two-year season bars: Exo Crop's signature visual. One bar, 24 months, each crop in its fixed
// colour, bare soil hatched, month ticks below. Drawn to scale from layoutSeasons().
// Server-safe (no hooks). Always shown with a caption saying the windows are typical.

import { CROP_STYLES, WHITE_TEXT_FILLS } from "@/components/shared/crops";
import { layoutSeasons, monthName, MONTH_INITIALS, type Region, type SeasonLayout } from "@/components/shared/seasons";

export type SeasonBarsProps = {
  sequence: readonly string[];
  region?: Region;
  /** Bar length in months. */
  months?: number;
  /** "md" for cards, "lg" for the rotation sheet, "sm" for compact rows (no labels inside). */
  size?: "sm" | "md" | "lg";
  /** Show "Year 1 / Year 2" above the bar. */
  yearLabels?: boolean;
  className?: string;
};

const HEIGHT = { sm: "h-6", md: "h-10", lg: "h-14" } as const;

/** Sentence for screen readers and for captions: "Corn mid Apr to mid Sep, bare soil ...". */
export function describeSeasons(layout: SeasonLayout): string {
  return layout.segments
    .map((s) => `${s.label} ${monthName(s.start)} to ${monthName(s.end)}`)
    .join(", ");
}

export function SeasonBars({ sequence, region = "piedmont", months = 24, size = "md", yearLabels = true, className = "" }: SeasonBarsProps) {
  const layout = layoutSeasons(sequence, region, months);
  const pct = (t: number) => `${(t / months) * 100}%`;
  const years = Math.ceil(months / 12);

  return (
    <figure className={`m-0 ${className}`}>
      {yearLabels ? (
        <div aria-hidden="true" className="mb-1 flex text-[12px] text-muted">
          {Array.from({ length: years }, (_, y) => (
            <span key={y} className="flex-1">
              Year {y + 1}
            </span>
          ))}
        </div>
      ) : null}

      <div
        role="img"
        aria-label={`Two-year season bar. ${describeSeasons(layout)}.`}
        className={`relative w-full overflow-hidden rounded-lg border border-line bg-oat ${HEIGHT[size]}`}
      >
        {layout.segments.map((s, i) => {
          const style = CROP_STYLES[s.kind];
          const span = s.end - s.start;
          const showLabel = size !== "sm" && s.kind !== "bare" && span >= 3.5;
          return (
            <div
              key={i}
              title={`${s.label}: ${monthName(s.start)} to ${monthName(s.end)}`}
              className={`absolute inset-y-0 flex items-center overflow-hidden px-2 text-[12px] font-medium leading-none ${style.fillClass} ${
                WHITE_TEXT_FILLS.has(s.kind) ? "text-paper" : "text-loam"
              } ${s.kind === "bare" ? "" : "shadow-[inset_-1px_0_0_rgb(31_42_31/0.18)]"}`}
              style={{ left: pct(s.start), width: pct(span) }}
            >
              {showLabel ? <span className="truncate">{s.label}</span> : null}
            </div>
          );
        })}
        {/* Year divider */}
        {Array.from({ length: years - 1 }, (_, y) => (
          <span key={y} aria-hidden="true" className="absolute inset-y-0 w-px bg-loam/50" style={{ left: pct((y + 1) * 12) }} />
        ))}
      </div>

      <div aria-hidden="true" className="figure mt-1 flex text-[11px] text-muted">
        {Array.from({ length: months }, (_, m) => (
          <span key={m} className={`flex-1 border-l pl-[3px] ${m % 12 === 0 ? "border-loam/50" : "border-line"}`}>
            {MONTH_INITIALS[m % 12]}
          </span>
        ))}
      </div>

      {layout.cycleMonths > months ? (
        <figcaption className="mt-1.5 text-[13px] text-muted">
          This rotation takes {layout.cycleMonths / 12} years; the first {years} are shown.
        </figcaption>
      ) : null}
      {layout.unknown.length > 0 ? (
        <figcaption className="mt-1.5 text-[13px] text-muted">
          Not drawn: {layout.unknown.join(", ")} (no typical planting window on file).
        </figcaption>
      ) : null}
    </figure>
  );
}

/** The caption every season bar needs somewhere near it. */
export const SEASON_BARS_NOTE = "Typical planting and harvest windows for this area; your dates will vary.";
