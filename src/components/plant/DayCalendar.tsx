"use client";

// Best-day calendar: the planting days as one row of tiles. Each tile carries the weekday, the
// date, the risk word on its risk colour and the risk as a figure; when a forecast is in it also
// carries that day's rain and high / low temperature. The best day is outlined and named.
// The row is a radio group: click a tile, or move with the arrow keys, Home and End.

import { useId, type KeyboardEvent } from "react";

import type { DayWeather } from "@/components/plant/forecastDays";
import { percentLabel, riskPercent } from "@/components/plant/planting";
import { formatDay, parseDay, RISK_WORD } from "@/components/shared/format";
import { RISK_FILL } from "@/components/shared/RiskLevel";
import type { PlantingDay } from "@/lib/types";

/** loading: the forecast call is in flight. ready: it answered. none: no forecast to show. */
export type WeatherState = "loading" | "ready" | "none";

export type DayCalendarProps = {
  days: readonly PlantingDay[];
  bestDate: string | null;
  selectedDate: string;
  onSelect: (date: string) => void;
  weather: Record<string, DayWeather>;
  weatherState: WeatherState;
  showRain: boolean;
  showTemps: boolean;
  /** Today as "YYYY-MM-DD", once known on the client; days before it are marked as past. */
  today: string | null;
  /** Name of the group for screen readers. */
  label: string;
  /** id of the panel that shows the selected day. */
  controls: string;
};

type MonthRun = { key: string; label: string; span: number };

function monthRuns(days: readonly PlantingDay[]): MonthRun[] {
  const runs: MonthRun[] = [];
  for (const d of days) {
    const key = d.date.slice(0, 7);
    const last = runs[runs.length - 1];
    if (last && last.key === key) last.span += 1;
    else runs.push({ key, label: parseDay(d.date).toLocaleDateString("en-US", { month: "long", year: "numeric" }), span: 1 });
  }
  return runs;
}

function tileLabel(day: PlantingDay, isBest: boolean, weather: DayWeather | undefined, isPast: boolean): string {
  const parts = [formatDay(day.date)];
  if (isBest) parts.push("best day");
  parts.push(`${RISK_WORD[day.level]} risk, ${riskPercent(day.risk)} % chance of a damaging dry spell`);
  if (weather) {
    const forecast = [
      weather.rain ? `${weather.rain} of rain` : null,
      weather.high ? `high ${weather.high}` : null,
      weather.low ? `low ${weather.low}` : null,
    ].filter(Boolean);
    if (forecast.length > 0) parts.push(`forecast ${forecast.join(", ")}`);
  }
  if (isPast) parts.push("already past");
  return parts.join(". ");
}

const FIGURE_ROW = "figure whitespace-nowrap text-[11px] leading-4 min-[1440px]:text-[12px]";

export function DayCalendar({
  days,
  bestDate,
  selectedDate,
  onSelect,
  weather,
  weatherState,
  showRain,
  showTemps,
  today,
  label,
  controls,
}: DayCalendarProps) {
  const idBase = useId();
  const columns = { gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` };
  const months = monthRuns(days);
  const weatherOpen = weatherState === "loading" || (weatherState === "ready" && (showRain || showTemps));

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, i: number) {
    let next = i;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = Math.min(days.length - 1, i + 1);
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = Math.max(0, i - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = days.length - 1;
    else return;
    event.preventDefault();
    if (next === i) return;
    onSelect(days[next].date);
    document.getElementById(`${idBase}-${next}`)?.focus();
  }

  return (
    <div>
      {months.length > 1 ? (
        <div aria-hidden="true" className="grid gap-1.5" style={columns}>
          {months.map((m) => (
            <span
              key={m.key}
              className="truncate border-b border-line pb-1 text-[12px] text-muted"
              style={{ gridColumn: `span ${m.span}` }}
            >
              {m.label}
            </span>
          ))}
        </div>
      ) : null}

      {/* pt-3 leaves room for the "Best day" tag that sits on the tile's top edge. */}
      <div role="radiogroup" aria-label={label} className="grid gap-1.5 pt-3" style={columns}>
        {days.map((day, i) => {
          const date = parseDay(day.date);
          const isBest = day.date === bestDate;
          const isSelected = day.date === selectedDate;
          const isPast = today !== null && day.date < today;
          const w = weather[day.date];
          const frame = isBest
            ? "border-field-green shadow-[inset_0_0_0_1.5px_var(--color-field-green)]"
            : isSelected
              ? "border-loam"
              : `${isPast ? "border-dashed" : ""} border-line hover:border-sage`;
          const ground = isSelected ? "bg-sage-soft" : isPast ? "bg-oat" : "bg-paper hover:bg-oat/70";
          return (
            <button
              key={day.date}
              id={`${idBase}-${i}`}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-controls={controls}
              aria-label={tileLabel(day, isBest, w, isPast)}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onSelect(day.date)}
              onKeyDown={(event) => onKeyDown(event, i)}
              className={`relative flex min-w-0 cursor-pointer flex-col items-center rounded-[10px]! border px-1 pb-1.5 pt-2.5 text-center transition-[background-color,border-color] duration-150 ${frame} ${ground}`}
            >
              {isBest ? (
                <span className="absolute left-1/2 top-0 z-10 flex h-[22px] -translate-x-1/2 -translate-y-1/2 items-center whitespace-nowrap rounded-full bg-field-green px-2 text-[11px] font-medium leading-none text-paper">
                  Best day
                </span>
              ) : null}

              <span className="text-[12px] leading-4 text-muted">{date.toLocaleDateString("en-US", { weekday: "short" })}</span>
              <span className="font-display text-[21px] font-semibold leading-7 tracking-tight text-loam">{date.getDate()}</span>

              <span className={`mt-1.5 flex h-11 w-full flex-col items-center justify-center rounded-md ${RISK_FILL[day.level]}`}>
                <span className="text-[12px] font-medium leading-4">{RISK_WORD[day.level]}</span>
                <span className={FIGURE_ROW}>{percentLabel(riskPercent(day.risk))}</span>
              </span>

              {/* Forecast rows: open while loading (so nothing jumps when the forecast lands) and
                  closed when there is no forecast to show. */}
              <span
                className={`grid w-full transition-[grid-template-rows] duration-200 ease-out ${weatherOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
              >
                <span className="min-h-0 overflow-hidden">
                  <span className="flex flex-col items-center pt-1.5">
                    {weatherState === "loading" ? (
                      <>
                        <span className="h-[18px] w-full animate-pulse rounded-[5px] bg-line/60" />
                        <span className="my-1 h-2 w-7 animate-pulse rounded-full bg-line/60" />
                        <span className="my-1 h-2 w-7 animate-pulse rounded-full bg-line/60" />
                      </>
                    ) : (
                      <>
                        {showRain ? (
                          <span className={`${FIGURE_ROW} w-full rounded-[5px] bg-sky/15 py-px text-loam`}>{w?.rain ?? "–"}</span>
                        ) : null}
                        {showTemps ? (
                          <>
                            <span className={`${FIGURE_ROW} text-loam`}>{w?.high ?? "–"}</span>
                            <span className={`${FIGURE_ROW} text-muted`}>{w?.low ?? "–"}</span>
                          </>
                        ) : null}
                      </>
                    )}
                  </span>
                </span>
              </span>

              {/* Notch on the rule below, pointing at the selected day. */}
              {isSelected ? (
                <span
                  aria-hidden="true"
                  className="absolute left-1/2 top-[calc(100%+12px)] size-2.5 -translate-x-1/2 rotate-45 border-l border-t border-line bg-paper"
                />
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
