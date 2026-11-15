"use client";

// Best-day calendar: the planting days as a grid of crisp tiles, seven to a row (so 14 days make two
// weeks). Each tile carries the weekday, the date in mono, the risk as a word on its risk colour
// with the risk as a figure, and, once a forecast is in, that day's rain. The best day has a teal
// ring and a "Best day" chip; the selected day has a separate teal-deep ring set off by a white gap.
// The grid is a radio group: click a tile, or move with the arrow keys (left and right by one day,
// up and down by a week), Home and End.

import { useId, type KeyboardEvent } from "react";

import type { DayWeather } from "@/components/plant/forecastDays";
import { percentLabel, riskPercent, shortDay } from "@/components/plant/planting";
import { Chip } from "@/components/shared/Chip";
import { formatDay, parseDay } from "@/components/shared/format";
import { RISK_FILL } from "@/components/shared/RiskLevel";
import { useLocale, useT } from "@/lib/i18n/client";
import { intlTag, type Locale } from "@/lib/i18n/locales";
import type { TFunction } from "@/lib/i18n/translate";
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
  /** Some day has a rain figure, so the rain row opens under the risk. */
  showRain: boolean;
  /** Today as "YYYY-MM-DD", once known on the client; days before it are marked as past. */
  today: string | null;
  /** Name of the group for screen readers. */
  label: string;
  /** id of the panel that shows the selected day. */
  controls: string;
};

/** Tiles per row. */
const COLUMNS = 7;

function tileLabel(t: TFunction, locale: Locale, day: PlantingDay, isBest: boolean, weather: DayWeather | undefined, isPast: boolean): string {
  const parts = [formatDay(day.date, locale)];
  if (isBest) parts.push(t("plant.tile.best"));
  parts.push(t("plant.tile.risk", { level: t(`plant.risk.${day.level}`), pct: riskPercent(day.risk) }));
  if (weather) {
    const forecast = [
      weather.rain ? t("plant.tile.rain", { rain: weather.rain }) : null,
      weather.high ? t("plant.tile.high", { value: weather.high }) : null,
      weather.low ? t("plant.tile.low", { value: weather.low }) : null,
    ].filter(Boolean);
    if (forecast.length > 0) parts.push(t("plant.tile.forecast", { list: forecast.join(", ") }));
  }
  if (isPast) parts.push(t("plant.tile.past"));
  return parts.join(". ");
}

/**
 * The ring around a tile. Best day: a teal border and ring. Selected day: a teal-deep ring set off
 * by a white gap, so it is distinct from the best-day ring even when a tile is both.
 */
function frameClass(isBest: boolean, isSelected: boolean, isPast: boolean): string {
  if (isBest && isSelected) {
    return "border-teal shadow-[0_0_0_1.5px_var(--color-teal),0_0_0_3.5px_var(--color-paper),0_0_0_5.5px_var(--color-teal-deep)]";
  }
  if (isBest) return "border-teal shadow-[0_0_0_1.5px_var(--color-teal)]";
  if (isSelected) return "border-line shadow-[0_0_0_2px_var(--color-paper),0_0_0_4px_var(--color-teal-deep)]";
  return `${isPast ? "border-dashed" : ""} border-line hover:border-sage`;
}

export function DayCalendar({
  days,
  bestDate,
  selectedDate,
  onSelect,
  weather,
  weatherState,
  showRain,
  today,
  label,
  controls,
}: DayCalendarProps) {
  const idBase = useId();
  const t = useT();
  const locale = useLocale();
  // The rain row opens only once a forecast is in. While it loads, and when none comes (offline, or
  // a place the forecast service has nothing for), it stays closed, so the layout never shifts.
  const rainOpen = weatherState === "ready" && showRain;

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, i: number) {
    let next = i;
    // Four columns on a phone, seven from 640 px: read the grid so up and down move one row either way.
    const grid = event.currentTarget.parentElement;
    const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length || COLUMNS : COLUMNS;
    if (event.key === "ArrowRight") next = Math.min(days.length - 1, i + 1);
    else if (event.key === "ArrowLeft") next = Math.max(0, i - 1);
    else if (event.key === "ArrowDown") next = Math.min(days.length - 1, i + cols);
    else if (event.key === "ArrowUp") next = Math.max(0, i - cols);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = days.length - 1;
    else return;
    event.preventDefault();
    if (next === i) return;
    onSelect(days[next].date);
    document.getElementById(`${idBase}-${next}`)?.focus();
  }

  return (
    // pt-3 leaves room for the "Best day" chip that sits on the top edge of the first row.
    <div role="radiogroup" aria-label={label} className="grid grid-cols-4 gap-x-2 gap-y-4 pt-3 sm:grid-cols-7 min-[1440px]:gap-x-2.5">
      {days.map((day, i) => {
        const date = parseDay(day.date);
        const isBest = day.date === bestDate;
        const isSelected = day.date === selectedDate;
        const isPast = today !== null && day.date < today;
        const w = weather[day.date];
        const ground = isSelected ? "bg-teal-soft" : isPast ? "bg-cream" : "bg-paper hover:bg-cream/70";
        return (
          <button
            key={day.date}
            id={`${idBase}-${i}`}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-controls={controls}
            aria-label={tileLabel(t, locale, day, isBest, w, isPast)}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onSelect(day.date)}
            onKeyDown={(event) => onKeyDown(event, i)}
            className={`relative flex min-w-0 flex-col rounded-control border px-1.5 pb-2 pt-3 text-left min-[1440px]:px-2 transition-[background-color,border-color,box-shadow] duration-150 ${frameClass(isBest, isSelected, isPast)} ${ground}`}
          >
            {isBest ? (
              <Chip tone="teal" size="sm" className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2">
                {t("plant.bestDay")}
              </Chip>
            ) : null}

            <span className="text-caption leading-none text-muted">{date.toLocaleDateString(intlTag(locale), { weekday: "short" })}</span>
            <span className="figure mt-1.5 text-[15px] font-medium leading-none text-loam min-[1440px]:text-[19px]">{shortDay(day.date, locale)}</span>

            <span className={`mt-2.5 flex flex-col rounded-md px-1.5 py-1.5 min-[1440px]:px-2 ${RISK_FILL[day.level]}`}>
              <span className="text-[12px] font-medium leading-4 min-[1440px]:text-[13px]">{t(`plant.risk.${day.level}`)}</span>
              <span className="figure text-[12px] leading-4">{percentLabel(riskPercent(day.risk))}</span>
            </span>

            {/* Forecast rain: closed until a forecast is in, then it eases open. */}
            <span
              className={`grid transition-[grid-template-rows] duration-200 ease-out ${rainOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
            >
              <span className="min-h-0 overflow-hidden">
                <span className="mt-1.5 block whitespace-nowrap rounded-[5px] bg-sky/15 px-0.5 py-0.5 text-center">
                  <span className="figure text-[12px] leading-4 text-loam">{w?.rain ?? "–"}</span>
                </span>
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
