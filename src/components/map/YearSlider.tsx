// Year slider for layers whose values change over time: a labelled range input over the years in
// the layer file, with the chosen year as a figure. values[i] in the file matches years[i].
//
// The native range input stays (arrow keys, Home and End, touch, screen readers); only its look is
// replaced: a 4 px line track that fills with teal up to the thumb, a 20 px teal thumb with a white
// ring, and mono year labels. The filled part is a separate element behind a transparent input, so
// no browser needs a gradient hack. It sits in the controls card, so it draws no border of its own.

import { useId } from "react";

import { useT } from "@/lib/i18n/client";

// The thumb is THUMB px wide and its centre travels from THUMB / 2 to (width - THUMB / 2), so the
// fill and the tick marks are placed on that same inset travel, not on the full width.
const THUMB = 20;
/** Past this many years the ticks would run together, so none are drawn. */
const MAX_TICKS = 16;

// Class names are written out in full (never joined from parts), so Tailwind's scanner finds them.
// WebKit and Firefox style the track and thumb through different pseudo-elements, so each rule is
// written twice; they cannot share one selector list.
const RANGE_INPUT =
  "absolute inset-0 m-0 size-full cursor-pointer appearance-none bg-transparent " +
  "[&::-webkit-slider-runnable-track]:h-5 [&::-webkit-slider-runnable-track]:appearance-none [&::-webkit-slider-runnable-track]:bg-transparent " +
  "[&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full " +
  "[&::-webkit-slider-thumb]:border-[3px] [&::-webkit-slider-thumb]:border-solid [&::-webkit-slider-thumb]:border-paper [&::-webkit-slider-thumb]:bg-teal " +
  "[&::-webkit-slider-thumb]:shadow-[0_0_0_1px_var(--color-teal),0_2px_6px_rgb(18_38_42/0.28)] " +
  "[&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:duration-150 [&::-webkit-slider-thumb]:hover:scale-110 " +
  "[&::-moz-range-track]:h-5 [&::-moz-range-track]:bg-transparent " +
  "[&::-moz-range-thumb]:box-border [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:rounded-full " +
  "[&::-moz-range-thumb]:border-[3px] [&::-moz-range-thumb]:border-solid [&::-moz-range-thumb]:border-paper [&::-moz-range-thumb]:bg-teal " +
  "[&::-moz-range-thumb]:shadow-[0_0_0_1px_var(--color-teal),0_2px_6px_rgb(18_38_42/0.28)] " +
  "[&::-moz-range-thumb]:transition-transform [&::-moz-range-thumb]:duration-150 [&::-moz-range-thumb]:hover:scale-110 " +
  "motion-reduce:[&::-webkit-slider-thumb]:transition-none motion-reduce:[&::-moz-range-thumb]:transition-none";

export function YearSlider({
  years,
  index,
  onChange,
  changesOverTime,
}: {
  years: readonly number[];
  index: number;
  /** Called with the new position in `years`. */
  onChange: (index: number) => void;
  /** False when every year in the file holds the same values: there is nothing to slide through. */
  changesOverTime: boolean;
}) {
  const id = useId();
  const t = useT();
  const year = years[index];

  if (!changesOverTime) {
    return (
      <div>
        <p className="text-h4">{t("map.yearShown")}</p>
        <p className="mt-1 text-small text-loam-2">
          {years.length > 1 ? (
            t("map.year.same")
          ) : (
            <>
              {t("map.year.one")} <span className="figure">{year}</span>.
            </>
          )}
        </p>
      </div>
    );
  }

  const last = Math.max(years.length - 1, 1);
  // Where the thumb centre is along its travel, 0 to 1.
  const share = index / last;
  const along = (fraction: number) => `calc(${THUMB / 2}px + (100% - ${THUMB}px) * ${fraction.toFixed(4)})`;
  const ticks = years.length <= MAX_TICKS ? years : [];

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-h4">
          {t("map.yearShown")}
        </label>
        <output htmlFor={id} className="figure text-[24px] leading-none font-medium text-teal">
          {year}
        </output>
      </div>

      <div className="relative mt-4 h-5">
        {/* Track: a line, with teal from the start up to the thumb. */}
        <span aria-hidden="true" className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-line" />
        <span aria-hidden="true" className="absolute top-1/2 left-0 h-1 -translate-y-1/2 rounded-full bg-teal" style={{ width: along(share) }} />
        {/* One small tick per year on file. */}
        {ticks.map((y, i) => (
          <span
            key={y}
            aria-hidden="true"
            className={`absolute top-1/2 h-2 w-px -translate-x-1/2 -translate-y-1/2 ${i <= index ? "bg-paper/70" : "bg-muted/50"}`}
            style={{ left: along(i / last) }}
          />
        ))}
        <input
          id={id}
          type="range"
          min={0}
          max={years.length - 1}
          step={1}
          value={index}
          onChange={(event) => onChange(Number(event.target.value))}
          aria-valuetext={String(year)}
          className={RANGE_INPUT}
        />
      </div>

      <div aria-hidden="true" className="figure mt-1.5 flex justify-between text-caption leading-none text-muted">
        <span>{years[0]}</span>
        <span>{years[years.length - 1]}</span>
      </div>
    </div>
  );
}
