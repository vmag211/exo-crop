// The selected day, read out in full: its risk as a plain figure, the reasons the field data gives
// for it (quoted as written), and that day's forecast rain and temperature when a forecast is in.

import type { DayWeather } from "@/components/plant/forecastDays";
import type { WeatherState } from "@/components/plant/DayCalendar";
import { percentLabel, riskPercent } from "@/components/plant/planting";
import { formatDay, RISK_WORD } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import { RiskLevel } from "@/components/shared/RiskLevel";
import { EmptyState } from "@/components/shared/States";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import type { Glossary, PlantingDay } from "@/lib/types";

const SUBHEAD = "font-display text-[15px] font-semibold tracking-tight text-loam";

export function DayDetail({
  id,
  day,
  isBest,
  isPast,
  crop,
  glossary,
  weather,
  weatherState,
  forecastLabel,
  forecastAnswered,
}: {
  id: string;
  day: PlantingDay;
  isBest: boolean;
  isPast: boolean;
  crop: string;
  glossary: Glossary;
  weather: DayWeather | undefined;
  weatherState: WeatherState;
  /** "Live forecast" or "Saved forecast", with the source name. */
  forecastLabel: string | null;
  /** A forecast came back (live or saved), even if its dates miss the planting days. */
  forecastAnswered: boolean;
}) {
  const rows: [string, string | null][] = weather
    ? [
        ["Rain", weather.rain],
        ["Chance of rain", weather.rainChance],
        ["High", weather.high],
        ["Low", weather.low],
      ]
    : [];
  const shown = rows.filter((row): row is [string, string] => row[1] !== null);

  return (
    <section
      id={id}
      aria-label={`${formatDay(day.date)} in detail`}
      className="mt-4 grid grid-cols-[minmax(0,14.5rem)_minmax(0,1fr)_minmax(0,13.5rem)] gap-x-8 border-t border-line pt-5"
    >
      <div>
        <h3 className="text-[22px]">{formatDay(day.date)}</h3>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {isBest ? (
            <span className="inline-flex h-7 items-center gap-1 rounded-full border border-field-green bg-paper ps-2 pe-3 text-[13px] font-medium text-field-green">
              <Icon name="check" size={16} />
              Best day
            </span>
          ) : null}
          <RiskLevel level={day.level} />
          {isPast ? (
            <span className="inline-flex h-7 items-center rounded-full border border-dashed border-line px-3 text-[13px] text-loam-2">
              Already past
            </span>
          ) : null}
        </div>
        <p className="mt-4">
          <span className="figure block text-[44px] font-medium leading-none text-loam">{percentLabel(riskPercent(day.risk))}</span>
          <span className="mt-1.5 block text-[15px] leading-snug text-loam-2">
            chance of a damaging dry spell if you sow {crop} on this day
          </span>
        </p>
      </div>

      <div className="min-w-0">
        <h4 className={SUBHEAD}>Why it is rated {RISK_WORD[day.level].toLowerCase()} risk</h4>
        {day.reasons.length > 0 ? (
          <ul className="mt-2 space-y-1.5 text-[15px] leading-snug text-loam">
            {day.reasons.map((reason) => (
              <li key={reason} className="flex gap-2.5">
                <span aria-hidden="true" className="mt-[8px] size-1.5 shrink-0 rounded-full bg-sage" />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState className="mt-2">The field data gives no reasons for this day.</EmptyState>
        )}
        <WhatDoesThisMean glossary={glossary} glossaryKey="dry-spell" className="mt-3" />
      </div>

      <div className="min-w-0">
        <h4 className={SUBHEAD}>Weather forecast for this day</h4>
        {weatherState === "loading" ? (
          // The header above the calendar already shows the one loading cue; this is plain text.
          <p className="mt-2 text-[15px] leading-snug text-muted">Checking for a live forecast…</p>
        ) : shown.length > 0 ? (
          <>
            <dl className="mt-2 divide-y divide-line border-y border-line text-[14px]">
              {shown.map(([name, value]) => (
                <div key={name} className="flex items-baseline justify-between gap-3 py-1.5">
                  <dt className="text-loam-2">{name}</dt>
                  <dd className="figure text-loam">{value}</dd>
                </div>
              ))}
            </dl>
            {forecastLabel ? <p className="mt-2 text-[13px] leading-snug text-muted">{forecastLabel}</p> : null}
          </>
        ) : (
          <p className="mt-2 text-[15px] leading-snug text-loam-2">
            {weatherState !== "none"
              ? "The forecast we have does not cover this day."
              : forecastAnswered
                ? "The forecast we got does not cover this day. The risk here is the one saved with your field data."
                : "No day-by-day forecast is available right now. The risk here is the one saved with your field data."}
          </p>
        )}
      </div>
    </section>
  );
}
