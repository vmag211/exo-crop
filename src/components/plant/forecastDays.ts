// Matches the /api/forecast answer to the planting days, by date string. Pure, no I/O.
// Units are read from the answer and never assumed: rain is shown only when its unit is mm or
// inches, temperature only when its unit is °C or °F. Anything else is left out rather than guessed.
// What is shown is converted to the field's own unit system (inches and °F for US fields, mm and
// °C for the rest) through shared/units.ts, so the tiles read the way the grower measures.
//
// Forecast variables are the Open-Meteo daily names the route passes through
// (https://open-meteo.com/en/docs): precipitation_sum, precipitation_probability_max,
// temperature_2m_max, temperature_2m_min.

import { percentLabel } from "@/components/plant/planting";
import type { UnitSystem } from "@/components/shared/fieldMeta";
import { MM_PER_INCH } from "@/components/shared/format";
import type { Forecast } from "@/components/shared/routes";
import { formatRain, formatTempC, formatTempF } from "@/components/shared/units";
import { intlTag, type Locale } from "@/lib/i18n/locales";
import type { Source } from "@/lib/types";

export type DayWeather = {
  /** Forecast rain for the day in mm, for the running total. */
  rainMm: number | null;
  /** "0.31 in" for a US field, "8 mm" for the rest. */
  rain: string | null;
  /** "45%" */
  rainChance: string | null;
  /** "64 °F" for a US field, "18 °C" for the rest. */
  high: string | null;
  low: string | null;
};

export type ForecastRead = {
  byDate: Record<string, DayWeather>;
  /** Planting days with at least one forecast value. */
  covered: number;
  /** Planting days with a rain value. */
  rainDays: number;
  /** Rain summed over the planting days, in mm. Null unless every day has a rain value. */
  totalMm: number | null;
  showRain: boolean;
  showTemps: boolean;
};

function series(fc: Forecast, name: string): (number | null)[] | null {
  const vars: unknown = fc.vars;
  if (typeof vars !== "object" || vars === null) return null;
  const values = (vars as Record<string, unknown>)[name];
  if (!Array.isArray(values)) return null;
  return values.map((v) => (typeof v === "number" && Number.isFinite(v) ? v : null));
}

function unitOf(fc: Forecast, name: string): string {
  const units: unknown = fc.units;
  if (typeof units !== "object" || units === null) return "";
  const unit = (units as Record<string, unknown>)[name];
  return typeof unit === "string" ? unit.trim().toLowerCase().replace(/\s+/g, "") : "";
}

/** Multiplier to mm, or null when the unit is not one we know. */
function rainToMm(unit: string): number | null {
  if (unit === "mm" || unit === "mm/day") return 1;
  if (unit === "inch" || unit === "in" || unit === "inches") return MM_PER_INCH;
  return null;
}

function temperatureScale(unit: string): "C" | "F" | null {
  if (unit === "°c" || unit === "c" || unit === "degc" || unit === "celsius") return "C";
  if (unit === "°f" || unit === "f" || unit === "degf" || unit === "fahrenheit") return "F";
  return null;
}

/** A forecast temperature in the field's units, whichever scale the answer used. */
function temperature(value: number | null, scale: "C" | "F" | null, units: UnitSystem, locale: Locale): string | null {
  if (value === null || scale === null) return null;
  return scale === "C" ? formatTempC(value, units, locale) : formatTempF(value, units, locale);
}

/** Rain for a day tile: two decimals of an inch ("0.00 in"); whole mm, one decimal below 10, for metric. */
function dayRain(mm: number, units: UnitSystem, locale: Locale): string {
  if (units === "us") return formatRain(mm, "us", 2, locale);
  return mm === 0 ? formatRain(0, "metric", 0, locale) : formatRain(mm, "metric", undefined, locale);
}

export function readForecast(fc: Forecast, dates: readonly string[], units: UnitSystem, locale: Locale = "en"): ForecastRead {
  const index = new Map<string, number>();
  fc.dates.forEach((d, i) => {
    if (typeof d === "string" && !index.has(d.slice(0, 10))) index.set(d.slice(0, 10), i);
  });

  const rain = series(fc, "precipitation_sum");
  const rainFactor = rainToMm(unitOf(fc, "precipitation_sum"));
  const chance = unitOf(fc, "precipitation_probability_max") === "%" ? series(fc, "precipitation_probability_max") : null;
  const tmax = series(fc, "temperature_2m_max");
  const tmaxScale = temperatureScale(unitOf(fc, "temperature_2m_max"));
  const tmin = series(fc, "temperature_2m_min");
  const tminScale = temperatureScale(unitOf(fc, "temperature_2m_min"));

  const byDate: Record<string, DayWeather> = {};
  let covered = 0;
  let rainDays = 0;
  let sum = 0;
  let showRain = false;
  let showTemps = false;

  for (const date of dates) {
    const i = index.get(date);
    if (i === undefined) continue;
    const rawRain = rain?.[i] ?? null;
    const rainMm = rawRain !== null && rainFactor !== null && rawRain >= 0 ? rawRain * rainFactor : null;
    const rawChance = chance?.[i] ?? null;
    const day: DayWeather = {
      rainMm,
      rain: rainMm !== null ? dayRain(rainMm, units, locale) : null,
      rainChance: rawChance !== null ? percentLabel(Math.round(rawChance)) : null,
      high: temperature(tmax?.[i] ?? null, tmaxScale, units, locale),
      low: temperature(tmin?.[i] ?? null, tminScale, units, locale),
    };
    if (day.rain === null && day.rainChance === null && day.high === null && day.low === null) continue;
    byDate[date] = day;
    covered += 1;
    if (rainMm !== null) {
      rainDays += 1;
      sum += rainMm;
      showRain = true;
    }
    if (day.high !== null || day.low !== null) showTemps = true;
  }

  return {
    byDate,
    covered,
    rainDays,
    totalMm: dates.length > 0 && rainDays === dates.length ? Math.round(sum * 10) / 10 : null,
    showRain,
    showTemps,
  };
}

/** The forecast's own source block, when it has the shape of a Source. */
export function forecastSource(fc: Forecast): Source | null {
  const source: unknown = fc.source;
  if (typeof source !== "object" || source === null) return null;
  const s = source as Record<string, unknown>;
  return typeof s.dataset === "string" && typeof s.provider === "string" && typeof s.url === "string" ? (source as Source) : null;
}

/** "Sat, Nov 14, 5:12 PM" in the grower's own time zone; null when the time was not recorded. */
export function formatFetched(iso: string | null | undefined, locale: Locale = "en"): string | null {
  if (typeof iso !== "string" || !iso) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  return at.toLocaleString(intlTag(locale), { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
