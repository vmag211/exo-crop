// Frost window: one January-to-December bar. Between the median last spring frost and the median
// first fall frost the bar is the frost-free window (teal, labelled on the bar); either side of it
// frost is possible (pale sky, labelled where there is room, always in the same words). The month
// lines stop at the words. Under the bar, whiskers show each
// frost date's early-to-late range around its median. Dates are written out below ("Apr 6").
// With no frost dates (Choluteca) the file's own note is shown instead.
// The frost threshold is stored in °F; `units` says how to show it (°C for a metric field).

import { AXIS_TEXT, ChartEmpty, ChartSubtitle, FillKey, INK, Legend, LegendItem } from "@/components/story/charts/parts";
import {
  DAYS_IN_MONTH,
  DAYS_IN_YEAR,
  monthDayText,
  parseDateRange,
  type FrostDate,
  type MonthDay,
} from "@/components/story/charts/guards";
import { formatNumber, pct, plural } from "@/components/story/charts/scale";
import type { UnitSystem } from "@/components/shared/fieldMeta";
import { monthShort } from "@/components/shared/seasons";
import { formatTempF } from "@/components/shared/units";
import { type Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { makeT } from "@/lib/i18n/translate";

/** Position of a calendar day along the bar, 0 to 1 (centre of that day). */
const at = (d: MonthDay) => (d.doy + 0.5) / DAYS_IN_YEAR;

function Whisker({ date }: { date: FrostDate }) {
  const early = at(date.early);
  const late = at(date.late);
  return (
    <>
      <span
        className="absolute top-1/2 h-0.5 -translate-y-1/2"
        style={{ left: pct(early), width: pct(late - early), background: INK.rule }}
      />
      {[early, late].map((p) => (
        <span key={p} className="absolute inset-y-[3px] w-0.5" style={{ left: pct(p), background: INK.rule }} />
      ))}
      <span
        className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-loam ring-2 ring-paper"
        style={{ left: pct(at(date.median)) }}
      />
    </>
  );
}

function DateColumn({ title, date, last = false, locale }: { title: string; date: FrostDate; last?: boolean; locale: Locale }) {
  const t = makeT(locale);
  const dayText = (d: MonthDay) => monthDayText(d, locale);
  return (
    <div className={last ? "py-3 pl-4" : "border-r border-line py-3 pr-4"}>
      <dt className="text-[14px] text-loam-2">{title}</dt>
      <dd className="mt-1">
        <span className="figure block text-[24px] font-medium leading-none text-loam">{dayText(date.median)}</span>
        <span className="mt-1.5 block text-[13px] leading-snug text-muted">
          {t("story.chart.frost.earlyToLate")}
          <span className="figure text-loam-2">{dayText(date.early)}</span>
          {t("story.chart.frost.toWord")}
          <span className="figure text-loam-2">{dayText(date.late)}</span>
        </span>
      </dd>
    </div>
  );
}

/** A word set on the bar itself: mono, centred, never wrapped or spilling over its segment. */
const BAR_LABEL = "absolute inset-0 flex items-center justify-center overflow-hidden whitespace-nowrap font-mono text-[12px] leading-none";

/** A pale end of the bar is labelled only when it is wide enough for "Frost possible" (a share of the bar). */
const END_LABEL_MIN = 0.22;

// Async Server Component (it reads the page's language): render it from Server Components only.
export async function FrostChart({ data, units = "us" }: { data: unknown; units?: UnitSystem }) {
  const locale = await getLocale();
  const t = makeT(locale);
  const months = monthShort(locale);
  const parsed = parseDateRange(data, locale);
  if (!parsed.ok) return <ChartEmpty reason={parsed.reason} />;
  const { lastSpringFrost: spring, firstFallFrost: fall, frostFreeDays, thresholdF, note } = parsed.data;

  const hasDates = spring !== null && fall !== null;
  const frostFreeAllYear = !hasDates && frostFreeDays === DAYS_IN_YEAR;
  const showBar = hasDates || frostFreeAllYear;

  const from = hasDates ? at(spring.median) : 0;
  const to = hasDates ? at(fall.median) : 1;

  // The two pale ends say the same two words or nothing: a narrow end is left unlabelled, never
  // given a shorter word. The key below the bar stands in for any end left unlabelled.
  const labelSpring = hasDates && from >= END_LABEL_MIN;
  const labelFall = hasDates && 1 - to >= END_LABEL_MIN;

  // Where each month after January starts along the bar.
  const separators = DAYS_IN_MONTH.slice(1).map(
    (_, i) => DAYS_IN_MONTH.slice(0, i + 1).reduce((sum, d) => sum + d, 0) / DAYS_IN_YEAR,
  );

  return (
    <div className="@container">
      <ChartSubtitle>
        {hasDates ? t("story.chart.frost.subtitleDates") : t("story.chart.frost.subtitleDays")}
      </ChartSubtitle>

      <div className="mt-3 flex items-end justify-between gap-4">
        {frostFreeDays !== null ? (
          <p className="flex items-baseline gap-2">
            <span className="figure text-[clamp(1.75rem,1.15rem+2.5vw,2.5rem)] font-medium leading-none tracking-[-0.03em] text-loam">{formatNumber(frostFreeDays, 0, locale)}</span>
            <span className="text-[16px] text-loam-2">{plural(frostFreeDays, t("story.chart.frost.day"), t("story.chart.frost.days"))}</span>
          </p>
        ) : (
          <span />
        )}
        {thresholdF !== null ? (
          <p className="pb-0.5 text-right text-[13px] leading-snug text-muted">
            {t("story.chart.frost.meansPre")}
            <span className="figure text-loam-2">{formatTempF(thresholdF, units, locale)}</span>
            {t("story.chart.frost.meansPost")}
          </p>
        ) : null}
      </div>
      {/* The figure is the median length over the years read; the bar is drawn between the median
          dates. The two are different medians, so they can differ by a few days. */}
      {hasDates && frostFreeDays !== null ? (
        <p className="mt-2 max-w-[46ch] text-caption text-muted">
          {t("story.chart.frost.medianNote")}
        </p>
      ) : null}

      {showBar ? (
        <div aria-hidden="true" className="mt-4">
          <div className="flex">
            {DAYS_IN_MONTH.map((d, i) => (
              <span key={i} className={`${AXIS_TEXT} text-center`} style={{ flex: `${d} 1 0%` }}>
                {months[i]}
              </span>
            ))}
          </div>

          <div className="relative isolate mt-2 h-10 overflow-hidden rounded-[6px] border border-line bg-cream">
            {hasDates ? (
              <>
                <span className="absolute inset-y-0 left-0" style={{ width: pct(from), background: INK.skyWash }} />
                <span className="absolute inset-y-0 right-0" style={{ width: pct(1 - to), background: INK.skyWash }} />
              </>
            ) : null}
            <span className="absolute inset-y-0 bg-teal" style={{ left: pct(from), width: pct(to - from) }} />
            {separators.map((p) => (
              <span key={p} className="absolute inset-y-0 w-px bg-paper/45" style={{ left: pct(p) }} />
            ))}

            {/* Direct labels, above the month lines. Each word sits on a chip in the colour of the bar
                under it, so a line stops at the word instead of running through it. The window is always
                wide enough; a pale end only in a wide card, and only when it can hold the full words. */}
            <span className={`${BAR_LABEL} z-10 text-paper`} style={{ left: pct(from), width: pct(to - from), right: "auto" }}>
              <span className="rounded-sm bg-teal px-1.5 py-0.5">
                {hasDates ? t("story.chart.frost.window") : t("story.chart.frost.allYear")}
              </span>
            </span>
            {labelSpring ? (
              <span className={`${BAR_LABEL} z-10 text-loam-2 @max-[30rem]:hidden`} style={{ left: 0, width: pct(from), right: "auto" }}>
                <span className="rounded-sm px-1.5 py-0.5" style={{ background: INK.skyWash }}>
                  {t("story.chart.frost.possible")}
                </span>
              </span>
            ) : null}
            {labelFall ? (
              <span className={`${BAR_LABEL} z-10 text-loam-2 @max-[30rem]:hidden`} style={{ left: pct(to), width: pct(1 - to), right: "auto" }}>
                <span className="rounded-sm px-1.5 py-0.5" style={{ background: INK.skyWash }}>
                  {t("story.chart.frost.possible")}
                </span>
              </span>
            ) : null}
          </div>

          {hasDates ? (
            <div className="relative mt-2 h-5">
              <Whisker date={spring} />
              <Whisker date={fall} />
            </div>
          ) : null}
        </div>
      ) : null}

      {hasDates ? (
        <>
          <Legend className="mt-3">
            {/* The pale ends are labelled on the bar in a wide card, when both are wide enough; otherwise
                (a narrow card, or an end too short for the words) this key stands in. */}
            <LegendItem
              className={labelSpring && labelFall ? "@min-[30rem]:hidden" : undefined}
              swatch={<FillKey className="border border-line" style={{ background: INK.skyWash }} />}
            >
              {t("story.chart.frost.possible")}
            </LegendItem>
            <LegendItem swatch={<span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-loam" />}>
              {t("story.chart.frost.medianDate")}
            </LegendItem>
            <LegendItem
              swatch={
                <svg aria-hidden="true" width={22} height={10} viewBox="0 0 22 10" className="shrink-0">
                  <path d="M1.5 1.5v7M20.5 1.5v7M1.5 5h19" fill="none" stroke={INK.rule} strokeWidth={1.75} strokeLinecap="round" />
                </svg>
              }
            >
              {t("story.chart.frost.rangeKey")}
            </LegendItem>
          </Legend>

          <dl className="mt-3 grid grid-cols-2 border-t border-line">
            <DateColumn title={t("story.chart.frost.lastSpring")} date={spring} locale={locale} />
            <DateColumn title={t("story.chart.frost.firstFall")} date={fall} last locale={locale} />
          </dl>
        </>
      ) : note ? (
        <p className="mt-4 rounded-lg bg-teal-soft px-3.5 py-3 text-[15px] leading-snug text-loam">{note}</p>
      ) : null}
    </div>
  );
}
