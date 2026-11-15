// Bare months: a 12-month strip (bare / partly covered / crop growing), month initials, the bare
// count as a figure, and, when the field has a satellite greenness (NDVI) reading, that value for
// every month as a teal line with its values written under it. Without a reading the strip comes
// from the usual crop calendar and the subtitle says so. Server component: no state, nothing is
// read from the clock.

import { AXIS_TEXT, ChartEmpty, ChartSubtitle, INK, Legend, LegendItem } from "@/components/story/charts/parts";
import { bareRuns, parseMonths, type CoverState } from "@/components/story/charts/guards";
import { pct, plural, snap } from "@/components/story/charts/scale";

const COVER_WORD: Record<CoverState, string> = {
  bare: "Bare soil",
  partial: "Partly covered",
  crop: "Crop growing",
};

/** One month of the strip. Bare is hatched, a crop is solid teal, partly covered is half of each. */
function CoverCell({ state, className = "" }: { state: CoverState; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`relative block overflow-hidden rounded-[4px] border ${
        state === "crop" ? "border-teal bg-teal" : state === "partial" ? "border-line bg-teal-soft" : "fill-bare-hatch border-line"
      } ${className}`}
    >
      {state === "partial" ? <span className="absolute inset-x-0 bottom-0 block h-1/2 bg-teal" /> : null}
    </span>
  );
}

const NDVI_H = 64;

export function MonthsChart({ data }: { data: unknown }) {
  const parsed = parseMonths(data);
  if (!parsed.ok) return <ChartEmpty reason={parsed.reason} />;
  const { months, cover, ndvi, bareCount } = parsed.data;
  const runs = bareRuns(cover, months);

  const line = ndvi?.map((v, i) => `${i + 0.5} ${1 - v}`);
  const linePath = line ? `M${line.join(" L")}` : "";
  const areaPath = line ? `${linePath} L11.5 1 L0.5 1 Z` : "";

  return (
    <div>
      <ChartSubtitle>
        {ndvi
          ? "Ground cover by month, read from satellite greenness (NDVI)"
          : "Ground cover by month, from the usual crop calendar for this area (no satellite reading)"}
      </ChartSubtitle>

      <div className="mt-3 flex items-end justify-between gap-4">
        <p className="flex items-baseline gap-2">
          <span className="figure text-[40px] font-medium leading-none tracking-[-0.03em] text-loam">{bareCount}</span>
          <span className="text-[16px] text-loam-2">{plural(bareCount, "month bare", "months bare")}</span>
        </p>
        {runs ? <p className="figure pb-0.5 text-[13px] text-loam-2">{runs}</p> : null}
      </div>

      {/* The strip. Each month is one real list item that screen readers can read. */}
      <ol className="mt-4 grid grid-cols-12" aria-label="Ground cover in each month">
        {months.map((m, i) => (
          <li key={`${m}-${i}`} className="px-[1.5px]">
            <CoverCell state={cover[i]} className="h-9" />
            <span className="sr-only">
              {m}: {COVER_WORD[cover[i]].toLowerCase()}
              {ndvi ? `, greenness ${ndvi[i].toFixed(2)}` : ""}
            </span>
          </li>
        ))}
      </ol>
      <div aria-hidden="true" className={`${AXIS_TEXT} mt-2 grid grid-cols-12 text-center`}>
        {months.map((m, i) => (
          <span key={`${m}-${i}`}>{m.charAt(0)}</span>
        ))}
      </div>

      {/* A key for the three fills: a state is not a thing a label can sit on. */}
      <Legend className="mt-3">
        {(["bare", "partial", "crop"] as const).map((s) => (
          <LegendItem key={s} swatch={<CoverCell state={s} className="size-3.5" />}>
            {COVER_WORD[s]}
          </LegendItem>
        ))}
      </Legend>

      {ndvi ? (
        <div aria-hidden="true" className="@container mt-5">
          <p className={AXIS_TEXT}>Greenness (NDVI), 0 to 1</p>
          <div className="relative mt-5" style={{ height: NDVI_H }}>
            {[0, 0.5, 1].map((t) => (
              <span
                key={t}
                className={`absolute inset-x-0 h-px ${t === 0 ? "bg-loam/30" : "bg-line"}`}
                style={{ bottom: snap(t, NDVI_H) }}
              />
            ))}
            {[0.5, 1].map((t) => (
              <span key={t} className={`${AXIS_TEXT} absolute left-0`} style={{ bottom: `calc(${snap(t, NDVI_H)} + 3px)` }}>
                {t}
              </span>
            ))}
            <svg className="absolute inset-0 size-full overflow-visible" viewBox="0 0 12 1" preserveAspectRatio="none">
              <path d={areaPath} fill={INK.dataWash} />
              <path
                d={linePath}
                fill="none"
                stroke={INK.data}
                strokeWidth={1.75}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {ndvi.map((v, i) => (
              <span
                key={i}
                className="absolute size-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-teal ring-2 ring-paper"
                style={{ left: pct((i + 0.5) / 12), bottom: pct(v) }}
              />
            ))}
          </div>
          {/* Written without the leading zero (".24"), as a 0 to 1 scale needs none. Each month gets
              under 30 px in a three-up card, so there every second value is hidden (still in the
              screen-reader list above, in full). */}
          <div className="mt-2.5 grid grid-cols-12 text-center">
            {ndvi.map((v, i) => (
              <span key={i} className={`${AXIS_TEXT} tabular-nums @max-[26rem]:even:invisible`}>
                {v.toFixed(2).replace(/^(-?)0\./, "$1.")}
              </span>
            ))}
          </div>
          <div className={`${AXIS_TEXT} mt-1.5 grid grid-cols-12 text-center`}>
            {months.map((m, i) => (
              <span key={`${m}-${i}`}>{m.charAt(0)}</span>
            ))}
          </div>
        </div>
      ) : (
        <p className="mt-4 text-[13px] text-muted">Greenness values are not on file for this field, so only the cover is shown.</p>
      )}
    </div>
  );
}
