// Risky seasons: grouped monthly bars. For each month, the share of years with dry spells in the
// earlier period (pale sky, outlined), dry spells in the recent period (solid teal) and heat waves
// (loam-2 stripes). Bars start at zero. The rows under the chart are the key and the summary at
// once: each series, with its highest month. A hidden table carries the same numbers for screen
// readers, and each month shows them on hover.

import {
  AXIS_TEXT,
  ChartEmpty,
  ChartSubtitle,
  FillKey,
  GridLine,
  INK,
  READOUT_CLASS,
  YTick,
  readoutAlign,
} from "@/components/story/charts/parts";
import { parseMonthlyBars, type BarSeries } from "@/components/story/charts/guards";
import { along, niceAxis, pct, snap, withUnit } from "@/components/story/charts/scale";
import { monthLong, monthShort } from "@/components/shared/seasons";
import { intlTag, type Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { makeT, type TFunction } from "@/lib/i18n/translate";

type Look = { fill: string; edge?: string };

/** Earlier period is the pale outlined bar, the recent period the solid teal one, heat is striped. */
function lookFor(series: BarSeries, index: number): Look {
  const key = series.key.toLowerCase();
  if (key.includes("heat")) return { fill: INK.stripe };
  if (key.includes("early")) return { fill: INK.comparePale, edge: INK.compareEdge };
  if (key.includes("recent")) return { fill: INK.data };
  return [{ fill: INK.comparePale, edge: INK.compareEdge }, { fill: INK.data }, { fill: INK.stripe }][index % 3];
}

function Swatch({ look, className = "" }: { look: Look; className?: string }) {
  return (
    <FillKey
      className={`${look.edge || look.fill === INK.stripe ? "border" : ""} ${className}`}
      style={{ background: look.fill, borderColor: look.edge ?? (look.fill === INK.stripe ? INK.rule : undefined) }}
    />
  );
}

/** Names every month that shares the highest value: "May", "May and Jun", "4 months, including Jun". */
function peakLabel(peakAt: readonly number[], months: readonly string[], t: TFunction): string {
  if (peakAt.length === 1) return months[peakAt[0]];
  if (peakAt.length === 2) return t("story.chart.twoMonths", { a: months[peakAt[0]], b: months[peakAt[1]] });
  return t("story.chart.manyMonths", { count: peakAt.length, first: months[peakAt[0]] });
}

/**
 * A value for the key rows, split so only the number and its sign are set in the figure face:
 * "95% of years" -> { figure: "95%", rest: " of years" }. Other units stay whole in the figure.
 */
function keyValue(value: number, unit: string): { figure: string; rest: string } {
  if (unit.startsWith("%")) return { figure: `${value}%`, rest: unit.slice(1) };
  return { figure: `${value} ${unit}`, rest: "" };
}

/** "95%" in mono, " of years" in sans, and the two never split across lines. */
function KeyValue({ value, unit }: { value: number; unit: string }) {
  const { figure, rest } = keyValue(value, unit);
  return (
    <span className="whitespace-nowrap">
      <span className="figure text-loam">{figure}</span>
      {rest}
    </span>
  );
}

const PLOT = 156;
const PLOT_H = "h-[156px]";

// Async Server Component (it reads the page's language): render it from Server Components only.
export async function MonthlyBarsChart({ data }: { data: unknown }) {
  const locale: Locale = await getLocale();
  const t = makeT(locale);
  const parsed = parseMonthlyBars(data, locale);
  if (!parsed.ok) return <ChartEmpty reason={parsed.reason} />;
  const { unit, series } = parsed.data;
  // The data's month names are English; in another language the months are named from their position.
  const months = locale === "en" ? parsed.data.months : monthShort(locale);

  const axis = niceAxis(0, Math.max(1, ...series.flatMap((s) => s.values)), 5);
  const looks = series.map(lookFor);

  return (
    <div>
      <ChartSubtitle>{t("story.chart.bars.subtitle", { unit })}</ChartSubtitle>

      <div aria-hidden="true" className="mt-3 grid grid-cols-[2.25rem_1fr] gap-x-2">
        <p className={`${AXIS_TEXT} col-span-2 mb-3`}>{unit}</p>

        <div className={`relative ${PLOT_H}`}>
          {axis.ticks.map((tick) => (
            <YTick key={tick} fromBottom={snap(along(axis, tick), PLOT)}>
              {tick.toLocaleString(intlTag(locale), { maximumFractionDigits: axis.decimals })}
            </YTick>
          ))}
        </div>

        <div className={`relative ${PLOT_H}`}>
          {axis.ticks.map((tick) => (
            <GridLine key={tick} fromBottom={snap(along(axis, tick), PLOT)} strong={tick === axis.lo} />
          ))}
          <ol className="absolute inset-0 grid grid-cols-12">
            {months.map((m, i) => (
              <li
                key={`${m}-${i}`}
                className="group/mark relative flex h-full items-end justify-center gap-px px-[3px] transition-colors duration-150 hover:bg-teal-soft/70"
              >
                {series.map((s, si) => (
                  <span
                    key={s.key}
                    className="block max-w-[10px] flex-1 rounded-t-[2px]"
                    style={{
                      height: pct(along(axis, s.values[i])),
                      background: looks[si].fill,
                      boxShadow: looks[si].edge ? `inset 0 0 0 1px ${looks[si].edge}` : undefined,
                    }}
                  />
                ))}
                <div className={`${READOUT_CLASS} bottom-full mb-1 ${readoutAlign(i, 12, 4)}`}>
                  <p className="mb-1 text-[13px] font-medium leading-none text-loam">{m}</p>
                  {series.map((s, si) => (
                    <p key={s.key} className="flex items-center gap-2 py-px text-[12px] leading-snug text-loam-2">
                      <Swatch look={looks[si]} />
                      <span>{s.label}</span>
                      <span className="figure ml-auto pl-3 text-loam">{withUnit(String(s.values[i]), unit)}</span>
                    </p>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        </div>

        <span />
        <div className={`${AXIS_TEXT} mt-2 grid grid-cols-12 text-center`}>
          {months.map((m, i) => (
            <span key={`${m}-${i}`}>{m.charAt(0)}</span>
          ))}
        </div>
      </div>

      {/* The key doubles as the summary: each series, with its highest month. In a narrow card
          (three-up on the Honduras page) the sentence drops under the series name. */}
      <ul className="@container mt-4 border-t border-line">
        {series.map((s, si) => {
          const peak = Math.max(...s.values);
          const peakAt = s.values.flatMap((v, i) => (v === peak ? [i] : []));
          return (
            <li key={s.key} className="flex items-start gap-2.5 border-b border-line py-2 text-[14px] leading-snug">
              <Swatch look={looks[si]} className="mt-1" />
              <div className="flex min-w-0 flex-1 items-baseline justify-between gap-x-3 @max-[26rem]:flex-col @max-[26rem]:items-start @max-[26rem]:gap-y-0.5">
                <span className="shrink-0 whitespace-nowrap text-loam">{s.label}</span>
                <span className="text-pretty text-right text-[13px] text-muted @max-[26rem]:text-left">
                  {peak > 0 ? (
                    <>
                      {t("story.chart.bars.highestIn", { months: peakLabel(peakAt, locale === "en" ? months : monthLong(locale), t) })}
                      <KeyValue value={peak} unit={unit} />
                    </>
                  ) : (
                    <>
                      <KeyValue value={0} unit={unit} /> {t("story.chart.bars.everyMonth")}
                    </>
                  )}
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="sr-only">
        <table>
          <caption>{t("story.chart.bars.caption", { unit })}</caption>
          <thead>
            <tr>
              <th scope="col">{t("story.chart.bars.month")}</th>
              {series.map((s) => (
                <th key={s.key} scope="col">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {months.map((m, i) => (
              <tr key={`${m}-${i}`}>
                <th scope="row">{m}</th>
                {series.map((s) => (
                  <td key={s.key}>{withUnit(String(s.values[i]), unit)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
