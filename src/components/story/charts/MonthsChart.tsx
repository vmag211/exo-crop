// Bare months: a 12-month strip (bare / partly covered / crop growing), month initials, the bare
// count as a figure, and the satellite greenness (NDVI) for every month as a small line with its
// values written under it. Server component: no state, nothing is read from the clock.

import { ChartEmpty, ChartSubtitle, INK, Legend, LegendItem } from "@/components/story/charts/parts";
import { parseMonths, type CoverState } from "@/components/story/charts/guards";
import { pct, plural } from "@/components/story/charts/scale";

const COVER_WORD: Record<CoverState, string> = {
  bare: "Bare soil",
  partial: "Partly covered",
  crop: "Crop growing",
};

/** One month of the strip. Bare is hatched, a crop is sage, partly covered is half of each. */
function CoverCell({ state, className = "" }: { state: CoverState; className?: string }) {
  const edge = state === "crop" ? { borderColor: INK.sageEdge } : undefined;
  return (
    <span
      aria-hidden="true"
      className={`relative block overflow-hidden rounded-[4px] border ${
        state === "crop" ? "bg-sage" : "fill-bare-hatch border-line"
      } ${className}`}
      style={edge}
    >
      {state === "partial" ? (
        <span
          className="absolute inset-x-0 bottom-0 block h-1/2 border-t bg-sage"
          style={{ borderColor: INK.sageEdge }}
        />
      ) : null}
    </span>
  );
}

/** "Nov to Apr": the runs of bare months, read round the year end ("Dec, Jan" is one run). */
function bareRuns(cover: readonly CoverState[], months: readonly string[]): string {
  const bare = cover.map((c) => c === "bare");
  if (bare.every(Boolean)) return "All year";
  const runs: string[] = [];
  for (let i = 0; i < 12; i++) {
    if (!bare[i] || bare[(i + 11) % 12]) continue;
    let end = i;
    while (bare[(end + 1) % 12]) end = (end + 1) % 12;
    runs.push(end === i ? months[i] : `${months[i]} to ${months[end]}`);
  }
  return runs.join(", ");
}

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
      <ChartSubtitle>Ground cover by month, read from satellite greenness (NDVI)</ChartSubtitle>

      <div className="mt-3 flex items-end justify-between gap-4">
        <p className="flex items-baseline gap-2">
          <span className="figure text-[36px] font-medium leading-none text-loam">{bareCount}</span>
          <span className="text-[16px] text-loam-2">{plural(bareCount, "month bare", "months bare")}</span>
        </p>
        {runs ? <p className="pb-0.5 text-[14px] text-loam-2">{runs}</p> : null}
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
      <div aria-hidden="true" className="mt-1.5 grid grid-cols-12 text-center text-[12px] leading-none text-muted">
        {months.map((m, i) => (
          <span key={`${m}-${i}`}>{m.charAt(0)}</span>
        ))}
      </div>

      <Legend className="mt-3">
        {(["bare", "partial", "crop"] as const).map((s) => (
          <LegendItem key={s} swatch={<CoverCell state={s} className="size-3.5" />}>
            {COVER_WORD[s]}
          </LegendItem>
        ))}
      </Legend>

      {ndvi ? (
        <div aria-hidden="true" className="@container mt-5">
          <p className="text-[12px] leading-none text-muted">Greenness (NDVI), 0 to 1</p>
          <div className="relative mt-5 h-16">
            {[0, 0.5, 1].map((t) => (
              <span
                key={t}
                className={`absolute inset-x-0 h-px ${t === 0 ? "bg-loam/30" : "bg-line"}`}
                style={{ bottom: pct(t) }}
              />
            ))}
            {[0.5, 1].map((t) => (
              <span
                key={t}
                className="figure absolute left-0 text-[12px] leading-none text-muted"
                style={{ bottom: `calc(${pct(t)} + 3px)` }}
              >
                {t}
              </span>
            ))}
            <svg className="absolute inset-0 size-full overflow-visible" viewBox="0 0 12 1" preserveAspectRatio="none">
              <path d={areaPath} fill="color-mix(in srgb, var(--color-field-green) 11%, transparent)" />
              <path
                d={linePath}
                fill="none"
                stroke="var(--color-field-green)"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {ndvi.map((v, i) => (
              <span
                key={i}
                className="absolute size-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-field-green ring-2 ring-paper"
                style={{ left: pct((i + 0.5) / 12), bottom: pct(v) }}
              />
            ))}
          </div>
          {/* Written without the leading zero (".24"), as a 0 to 1 scale needs none. Each month gets
              under 30 px in a three-up card, so there every second value is hidden (still in the
              screen-reader list above, in full). */}
          <div className="mt-2 grid grid-cols-12 text-center">
            {ndvi.map((v, i) => (
              <span key={i} className="figure text-[12px] leading-none text-muted @max-[26rem]:even:invisible">
                {v.toFixed(2).replace(/^(-?)0\./, "$1.")}
              </span>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-12 text-center text-[12px] leading-none text-muted">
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
