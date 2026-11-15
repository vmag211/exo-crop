// Water trend: one value per year as a teal line with a dot on every year, a hairline grid, a
// labelled y axis (with its unit) and year axis, the latest year emphasised and labelled on the
// line itself, and the trend written out in words from data.trend. The dashed line uses the slope
// stated in the file, anchored on the average of the plotted years, and is left out if it would
// leave the axis. The sentence under the chart carries the key for the dashed line, so there is no
// separate legend.

import {
  AXIS_TEXT,
  ChartEmpty,
  ChartSubtitle,
  GridLine,
  INK,
  LineKey,
  YTick,
} from "@/components/story/charts/parts";
import { parseLine, type TrendDirection } from "@/components/story/charts/guards";
import { along, decimalsOf, formatNumber, niceAxis, pct, snap, unitInWords } from "@/components/story/charts/scale";
import type { Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { makeT } from "@/lib/i18n/translate";

const PLOT = 176;
const PLOT_H = "h-[176px]";

/** "2 inches", "51 millimetres", "1.4 percentage points": the unit a change is written in. */
function changeUnit(unit: string, amount: number, locale: Locale): string {
  const t = makeT(locale);
  if (unit.startsWith("%")) return t("story.chart.line.points");
  if (unit === "in") return t(amount === 1 ? "story.chart.line.inch" : "story.chart.line.inches");
  return unitInWords(unit, locale);
}

/** A short unit that can sit beside a number on the chart: "11.8 in", "27.2%". Long units stay on the axis. */
function inlineUnit(unit: string): string {
  if (unit.startsWith("%")) return "%";
  return unit.length <= 3 ? ` ${unit}` : "";
}

function TrendArrow({ direction }: { direction: TrendDirection }) {
  const d = direction === "up" ? "M12 19V5M6 11l6-6 6 6" : direction === "down" ? "M12 5v14M6 13l6 6 6-6" : "M5 12h14M13 6l6 6-6 6";
  return (
    <svg aria-hidden="true" width={18} height={18} viewBox="0 0 24 24" className="mt-0.5 shrink-0 text-loam-2">
      <path d={d} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Async Server Component (it reads the page's language): render it from Server Components only.
export async function LineChart({ data }: { data: unknown }) {
  const locale = await getLocale();
  const t = makeT(locale);
  const DIRECTION_WORD: Record<TrendDirection, string> = {
    up: t("story.chart.line.rising"),
    down: t("story.chart.line.falling"),
    flat: t("story.chart.line.steady"),
  };
  const parsed = parseLine(data, locale);
  if (!parsed.ok) return <ChartEmpty reason={parsed.reason} />;
  const { metric, unit, points, trend } = parsed.data;

  const first = points[0];
  const last = points[points.length - 1];
  const span = last.year - first.year;
  const values = points.map((p) => p.value);
  const lowest = points.reduce((a, b) => (b.value < a.value ? b : a));
  const highest = points.reduce((a, b) => (b.value > a.value ? b : a));
  const axis = niceAxis(Math.min(...values), Math.max(...values), 5);
  const fmt = (v: number) => formatNumber(v, decimalsOf(v, 2), locale);
  const tick = (v: number) => formatNumber(v, axis.decimals, locale);
  // An axis that starts above zero exaggerates a drop, so the chart says where it starts.
  const cut = axis.lo > 0;

  const x = (year: number) => (year - first.year) / span;
  const y = (v: number) => along(axis, v);

  const step = span >= 15 ? 5 : span >= 6 ? 2 : 1;
  const years: number[] = [];
  for (let yr = Math.ceil(first.year / step) * step; yr <= last.year; yr += step) years.push(yr);

  const path = points.map((p) => `${(x(p.year) * 100).toFixed(3)} ${((1 - y(p.value)) * 100).toFixed(3)}`);

  // The stated slope drawn through the mean of the plotted years.
  let trendPath: string | null = null;
  if (trend) {
    const meanYear = points.reduce((s, p) => s + p.year, 0) / points.length;
    const meanValue = values.reduce((s, v) => s + v, 0) / values.length;
    const at = (year: number) => meanValue + (trend.perDecade / 10) * (year - meanYear);
    const a = at(first.year);
    const b = at(last.year);
    if (a >= axis.lo && a <= axis.hi && b >= axis.lo && b <= axis.hi) {
      trendPath = `M0 ${((1 - y(a)) * 100).toFixed(3)} L100 ${((1 - y(b)) * 100).toFixed(3)}`;
    }
  }

  const amount = trend ? Math.abs(trend.perDecade) : 0;
  const summary =
    t("story.chart.line.summary", {
      metric,
      unit: unitInWords(unit, locale),
      first: String(first.year),
      last: String(last.year),
      low: fmt(lowest.value),
      lowYear: String(lowest.year),
      high: fmt(highest.value),
      highYear: String(highest.year),
      latest: fmt(last.value),
    }) + (cut ? ` ${t("story.chart.line.axisStarts", { start: tick(axis.lo) })}` : "");

  return (
    <div>
      <ChartSubtitle>
        {t("story.chart.line.subtitle", { metric, unit: unitInWords(unit, locale), first: String(first.year), last: String(last.year) })}
      </ChartSubtitle>

      <div className="mt-3 grid grid-cols-[2.75rem_1fr_4.25rem] gap-x-2">
        <p aria-hidden="true" className={`${AXIS_TEXT} col-span-3 mb-3`}>
          {cut ? `${unit} · ${t("story.chart.line.axisNote", { start: tick(axis.lo) })}` : unit}
        </p>

        <div aria-hidden="true" className={`relative ${PLOT_H}`}>
          {axis.ticks.map((tk) => (
            <YTick key={tk} fromBottom={snap(y(tk), PLOT)}>
              {tick(tk)}
            </YTick>
          ))}
        </div>

        <div role="img" aria-label={summary} className={`relative ${PLOT_H}`}>
          {axis.ticks.map((tk) => (
            <GridLine key={tk} fromBottom={snap(y(tk), PLOT)} strong={tk === axis.lo && axis.lo === 0} dashed={tk === axis.lo && cut} />
          ))}
          {/* Year ticks hang below the baseline. */}
          {years.map((yr) => (
            <span key={yr} aria-hidden="true" className="absolute -bottom-1 h-1 w-px bg-loam/30" style={{ left: pct(x(yr)) }} />
          ))}

          <svg
            aria-hidden="true"
            className="absolute inset-0 size-full overflow-visible"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            {trendPath ? (
              <path
                d={trendPath}
                fill="none"
                stroke={INK.rule}
                strokeWidth={1.5}
                strokeDasharray="5 4"
                vectorEffect="non-scaling-stroke"
              />
            ) : null}
            <path
              d={`M${path.join(" L")}`}
              fill="none"
              stroke={INK.data}
              strokeWidth={1.75}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {points.slice(0, -1).map((p) => (
            <span
              key={p.year}
              aria-hidden="true"
              className="absolute size-[5px] -translate-x-1/2 translate-y-1/2 rounded-full"
              style={{ left: pct(x(p.year)), bottom: pct(y(p.value)), background: INK.data }}
            />
          ))}
          <span
            aria-hidden="true"
            className="absolute size-3 -translate-x-1/2 translate-y-1/2 rounded-full ring-[3px] ring-paper"
            style={{ left: "100%", bottom: pct(y(last.value)), background: INK.data }}
          />
        </div>

        {/* The latest value is labelled on the line itself, at the height of its point. */}
        <div aria-hidden="true" className={`relative ${PLOT_H}`}>
          <p
            className="absolute left-2 -translate-y-1/2 leading-tight"
            style={{ top: pct(Math.min(0.88, Math.max(0.12, 1 - y(last.value)))) }}
          >
            <span className="figure block whitespace-nowrap text-[14px] font-medium text-loam">
              {fmt(last.value)}
              {inlineUnit(unit)}
            </span>
            <span className={`${AXIS_TEXT} mt-0.5 block`}>{last.year}</span>
          </p>
        </div>

        <span />
        <div aria-hidden="true" className="relative mt-2.5 h-4">
          {years.map((yr) => (
            <span key={yr} className={`${AXIS_TEXT} absolute -translate-x-1/2`} style={{ left: pct(x(yr)) }}>
              {yr}
            </span>
          ))}
        </div>
        <span />
      </div>

      {trend ? (
        <p className="mt-4 flex items-start gap-2 text-[15px] leading-snug text-loam">
          <TrendArrow direction={trend.direction} />
          <span>
            <span className="font-medium">{DIRECTION_WORD[trend.direction]}</span>
            {trend.direction === "flat" ? t("story.chart.line.changesOnly") : t("story.chart.line.byAbout")}
            <span className="figure">
              {formatNumber(amount, decimalsOf(amount, 2), locale)} {changeUnit(unit, amount, locale)}
            </span>{" "}
            {t("story.chart.line.perDecade", { first: String(first.year), last: String(last.year) })}
            {trendPath ? (
              <span className="ml-2 inline-flex translate-y-[2px] items-center gap-1.5 text-[13px] text-muted">
                <LineKey color={INK.rule} dashed />
                {t("story.chart.line.trendLine")}
              </span>
            ) : null}
          </span>
        </p>
      ) : (
        <p className="mt-4 text-[14px] text-muted">{t("story.chart.line.noTrend")}</p>
      )}
    </div>
  );
}
