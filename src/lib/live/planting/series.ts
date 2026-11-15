// Daily series on one continuous calendar, built from the arrays the caller passes in.
// Missing values are null. Pure, no I/O.

import { isoToDay } from "./calendar";
import type { ForecastDaily } from "./forecast";

export type ClimateInput = {
  dates: string[];
  precipMm: (number | null)[];
  tmaxC: (number | null)[];
  tminC: (number | null)[];
  rootWetness: (number | null)[];
};

/** Daily values on consecutive days: index i is day number `start + i`. */
export type DailySeries = {
  start: number;
  length: number;
  precip: (number | null)[];
  tmax: (number | null)[];
  tmin: (number | null)[];
  wet: (number | null)[];
};

/** A record longer than this (about 110 years) is a bad date, not a climate record. */
const MAX_SPAN_DAYS = 40000;

/** NASA POWER marks missing values -999; anything that low, or not finite, is missing. */
function clean(v: number | null | undefined): number | null {
  return typeof v === "number" && Number.isFinite(v) && v > -900 ? v : null;
}

export function percentile(values: number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return Number.NaN;
  const k = ((sorted.length - 1) * q) / 100;
  const lo = Math.floor(k);
  const hi = Math.ceil(k);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (k - lo);
}

export function median(values: number[]): number | null {
  return values.length === 0 ? null : percentile(values, 50);
}

/** Put the climate arrays on a continuous calendar. Null when there are no usable dates. */
export function toSeries(climate: ClimateInput | null): DailySeries | null {
  if (!climate) return null;
  const days: { day: number; i: number }[] = [];
  for (let i = 0; i < climate.dates.length; i++) {
    const day = isoToDay(climate.dates[i]);
    if (day !== null) days.push({ day, i });
  }
  if (days.length === 0) return null;
  let first = days[0].day;
  let last = days[0].day;
  for (const { day } of days) {
    if (day < first) first = day;
    if (day > last) last = day;
  }
  const length = last - first + 1;
  if (length > MAX_SPAN_DAYS) return null;
  const blank = (): (number | null)[] => new Array<number | null>(length).fill(null);
  const series: DailySeries = { start: first, length, precip: blank(), tmax: blank(), tmin: blank(), wet: blank() };
  for (const { day, i } of days) {
    const at = day - first;
    const rain = clean(climate.precipMm[i]);
    series.precip[at] = rain !== null && rain >= 0 ? rain : null;
    series.tmax[at] = clean(climate.tmaxC[i]);
    series.tmin[at] = clean(climate.tminC[i]);
    series.wet[at] = clean(climate.rootWetness[i]);
  }
  return series;
}

export type ForecastDay = { rain: number | null; et0: number | null; tmax: number | null; tmin: number | null };

/** Look up a forecast day by day number; null when the forecast does not cover it. */
export type ForecastLookup = (dayNumber: number) => ForecastDay | null;

export function indexForecast(forecast: ForecastDaily | null): ForecastLookup {
  const byDay = new Map<number, ForecastDay>();
  if (forecast) {
    for (let i = 0; i < forecast.dates.length; i++) {
      const day = isoToDay(forecast.dates[i]);
      if (day === null) continue;
      const rain = clean(forecast.precipMm[i]);
      byDay.set(day, {
        rain: rain !== null && rain >= 0 ? rain : null,
        et0: clean(forecast.et0Mm[i]),
        tmax: clean(forecast.tmaxC[i]),
        tmin: clean(forecast.tminC[i]),
      });
    }
  }
  return (dayNumber) => byDay.get(dayNumber) ?? null;
}
