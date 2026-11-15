// The selected day, read out in full: its risk as a plain figure, the reasons the field data gives
// for it (quoted as written), and that day's forecast rain and temperature when a forecast is in.
// The forecast figures arrive already in the field's units (see forecastDays.ts).

import type { DayWeather } from "@/components/plant/forecastDays";
import type { WeatherState } from "@/components/plant/DayCalendar";
import { percentLabel, riskPercent } from "@/components/plant/planting";
import { Chip } from "@/components/shared/Chip";
import { formatDay, RISK_WORD } from "@/components/shared/format";
import { RiskLevel } from "@/components/shared/RiskLevel";
import { EmptyState } from "@/components/shared/States";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import type { Glossary, PlantingDay } from "@/lib/types";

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
      className="mt-6 grid grid-cols-1 gap-x-8 gap-y-5 border-t border-line pt-6 md:grid-cols-[13rem_minmax(0,1fr)]"
    >
      <div>
        <p className="eyebrow">Selected day</p>
        <h3 className="mt-1.5 text-h3">{formatDay(day.date)}</h3>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {isBest ? (
            <Chip tone="teal" icon="check">
              Best day
            </Chip>
          ) : null}
          <RiskLevel level={day.level} />
          {isPast ? <Chip tone="outline">Already past</Chip> : null}
        </div>
        <p className="mt-5">
          <span className="figure block text-[clamp(1.875rem,1.2rem+2.8vw,2.75rem)] font-medium leading-none text-loam">{percentLabel(riskPercent(day.risk))}</span>
          <span className="mt-2 block text-small text-loam-2">chance of a damaging dry spell if you sow {crop} on this day</span>
        </p>
      </div>

      <div className="min-w-0 space-y-6">
        <div>
          <h4 className="text-h4">Why it is rated {RISK_WORD[day.level].toLowerCase()} risk</h4>
          {day.reasons.length > 0 ? (
            <ul className="mt-2.5 space-y-2 text-[15px] leading-snug text-loam">
              {day.reasons.map((reason) => (
                <li key={reason} className="flex gap-2.5">
                  <span aria-hidden="true" className="mt-[8px] size-1.5 shrink-0 rounded-full bg-teal" />
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState className="mt-2.5">The field data gives no reasons for this day.</EmptyState>
          )}
          <WhatDoesThisMean glossary={glossary} glossaryKey="dry-spell" className="mt-3" />
        </div>

        <div>
          <h4 className="text-h4">Weather forecast for this day</h4>
          {weatherState === "loading" ? (
            // The header above the calendar already shows the one loading cue; this is plain text.
            <p className="mt-2 text-[15px] leading-snug text-muted">Checking for a live forecast…</p>
          ) : shown.length > 0 ? (
            <>
              <dl className="mt-2.5 grid grid-cols-2 gap-2.5 min-[1440px]:grid-cols-4">
                {shown.map(([name, value]) => (
                  <div key={name} className="min-w-0 rounded-control bg-cream px-3 py-2.5">
                    <dt className="text-caption text-muted">{name}</dt>
                    <dd className="figure mt-0.5 text-[16px] font-medium text-loam">{value}</dd>
                  </div>
                ))}
              </dl>
              {forecastLabel ? <p className="mt-2 text-caption text-muted">{forecastLabel}</p> : null}
            </>
          ) : (
            <p className="mt-2 text-[15px] leading-snug text-loam-2">
              {weatherState !== "none"
                ? "The forecast we have does not cover this day."
                : forecastAnswered
                  ? "The forecast we got does not cover this day. The risk here comes from past seasons only."
                  : "No day-by-day forecast is available for this day. The risk here comes from past seasons only."}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
