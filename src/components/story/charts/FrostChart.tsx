// Frost window: one January-to-December bar. Between the median last spring frost and the median
// first fall frost the bar is the frost-free window; either side of it frost is possible. Under the
// bar, whiskers show each frost date's early-to-late range around its median. Dates are written out
// below ("Apr 6"). With no frost dates (Choluteca) the file's own note is shown instead.

import { ChartEmpty, ChartSubtitle, FillKey, INK, Legend, LegendItem } from "@/components/story/charts/parts";
import {
  DAYS_IN_MONTH,
  DAYS_IN_YEAR,
  parseDateRange,
  type FrostDate,
  type MonthDay,
} from "@/components/story/charts/guards";
import { pct, plural } from "@/components/story/charts/scale";
import { MONTH_SHORT } from "@/components/shared/seasons";

const dayText = (d: MonthDay) => `${MONTH_SHORT[d.month]} ${d.day}`;
/** Position of a calendar day along the bar, 0 to 1 (centre of that day). */
const at = (d: MonthDay) => (d.doy + 0.5) / DAYS_IN_YEAR;

const WINDOW_FILL = "var(--color-field-green)";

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

function DateColumn({ title, date, last = false }: { title: string; date: FrostDate; last?: boolean }) {
  return (
    <div className={last ? "py-3 pl-4" : "border-r border-line py-3 pr-4"}>
      <dt className="text-[14px] text-loam-2">{title}</dt>
      <dd className="mt-1">
        <span className="figure block text-[24px] font-medium leading-none text-loam">{dayText(date.median)}</span>
        <span className="mt-1.5 block text-[13px] leading-snug text-muted">
          Early to late: <span className="figure text-loam-2">{dayText(date.early)}</span> to{" "}
          <span className="figure text-loam-2">{dayText(date.late)}</span>
        </span>
      </dd>
    </div>
  );
}

export function FrostChart({ data }: { data: unknown }) {
  const parsed = parseDateRange(data);
  if (!parsed.ok) return <ChartEmpty reason={parsed.reason} />;
  const { lastSpringFrost: spring, firstFallFrost: fall, frostFreeDays, thresholdF, note } = parsed.data;

  const hasDates = spring !== null && fall !== null;
  const frostFreeAllYear = !hasDates && frostFreeDays === DAYS_IN_YEAR;
  const showBar = hasDates || frostFreeAllYear;

  const from = hasDates ? at(spring.median) : 0;
  const to = hasDates ? at(fall.median) : 1;

  // Where each month after January starts along the bar.
  const separators = DAYS_IN_MONTH.slice(1).map(
    (_, i) => DAYS_IN_MONTH.slice(0, i + 1).reduce((sum, d) => sum + d, 0) / DAYS_IN_YEAR,
  );

  return (
    <div>
      <ChartSubtitle>
        {hasDates
          ? "The usual frost-free window: median last spring frost to median first fall frost"
          : "Frost-free days in a year"}
      </ChartSubtitle>

      <div className="mt-3 flex items-end justify-between gap-4">
        {frostFreeDays !== null ? (
          <p className="flex items-baseline gap-2">
            <span className="figure text-[36px] font-medium leading-none text-loam">{frostFreeDays}</span>
            <span className="text-[16px] text-loam-2">{plural(frostFreeDays, "frost-free day", "frost-free days")}</span>
          </p>
        ) : (
          <span />
        )}
        {thresholdF !== null ? (
          <p className="pb-0.5 text-right text-[13px] leading-snug text-muted">
            Frost here means <span className="figure text-loam-2">{thresholdF} °F</span> or colder
          </p>
        ) : null}
      </div>

      {showBar ? (
        <div aria-hidden="true" className="mt-4">
          <div className="flex">
            {DAYS_IN_MONTH.map((d, i) => (
              <span
                key={i}
                className="text-center text-[12px] leading-none text-muted"
                style={{ flex: `${d} 1 0%` }}
              >
                {MONTH_SHORT[i]}
              </span>
            ))}
          </div>

          <div className="relative mt-1.5 h-9 overflow-hidden rounded-[6px] border border-line bg-oat">
            <span className="absolute inset-y-0 left-0" style={{ width: pct(from), background: INK.skyWash }} />
            <span className="absolute inset-y-0 right-0" style={{ width: pct(1 - to), background: INK.skyWash }} />
            <span className="absolute inset-y-0" style={{ left: pct(from), width: pct(to - from), background: WINDOW_FILL }} />
            {separators.map((p) => (
              <span key={p} className="absolute inset-y-0 w-px bg-paper/55" style={{ left: pct(p) }} />
            ))}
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
            <LegendItem swatch={<FillKey className="border border-line" style={{ background: INK.skyWash }} />}>
              Frost possible
            </LegendItem>
            <LegendItem swatch={<FillKey style={{ background: WINDOW_FILL }} />}>Frost-free window</LegendItem>
            <LegendItem
              swatch={<span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-loam" />}
            >
              Median date
            </LegendItem>
            <LegendItem
              swatch={
                <svg aria-hidden="true" width={22} height={10} viewBox="0 0 22 10" className="shrink-0">
                  <path d="M1.5 1.5v7M20.5 1.5v7M1.5 5h19" fill="none" stroke={INK.rule} strokeWidth={2} strokeLinecap="round" />
                </svg>
              }
            >
              Early to late range
            </LegendItem>
          </Legend>

          <dl className="mt-3 grid grid-cols-2 border-t border-line">
            <DateColumn title="Last spring frost" date={spring} />
            <DateColumn title="First fall frost" date={fall} last />
          </dl>
        </>
      ) : (
        <>
          {frostFreeAllYear ? (
            <Legend className="mt-3">
              <LegendItem swatch={<FillKey style={{ background: WINDOW_FILL }} />}>Frost-free all year</LegendItem>
            </Legend>
          ) : null}
          {note ? (
            <p className="mt-4 rounded-lg bg-sage-soft px-3.5 py-3 text-[15px] leading-snug text-loam">{note}</p>
          ) : null}
        </>
      )}
    </div>
  );
}
