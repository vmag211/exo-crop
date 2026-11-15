// Soil-water bucket for the planting calendar, ported from pipeline/model/planting.py (_extend).
// One layer of root-zone water, filled by rain and emptied by evaporation. Pure, no I/O.
//
// Water is kept as a share of the bucket (0 to 1) so it lines up with NASA POWER's root-zone
// wetness (GWETROOT, a 0-1 index) once that is scaled between the place's own 5th and 95th
// percentile. Each day:  water = share * capacity + rain * INFILTRATION - ET * stress,  where
// stress = min(1, share / 0.5) (evaporation slows once the root zone is under half full, in the
// spirit of the FAO-56 water-stress coefficient), clamped between empty and full.
//
// Evaporation (ET0, mm/day) comes from the forecast's own FAO-56 figure when there is one and
// otherwise from the Hargreaves equation (FAO-56 eq. 52) with extraterrestrial radiation from
// latitude and day of year (FAO-56 eq. 21): https://www.fao.org/4/x0490e/x0490e07.htm

import { SM_PERCENTILE } from "./baseline";
import { dayOfYear, dayToIso } from "./calendar";
import { median, percentile, type DailySeries, type ForecastLookup } from "./series";

/** Soil water capacity used when no soil survey figure is given, mm (typical loam, 0-100 cm; planting.py). */
export const DEFAULT_CAPACITY_MM = 150;
/** Share of daily rain that enters the root zone (planting.py). */
export const INFILTRATION = 0.8;
/** A wetness reading older than this many days is replaced by past years' typical level (planting.py). */
export const STALE_DAYS = 10;
/** Where the "enough water to plant" line sits when there is no wetness record (planting.py default 0.4). */
export const DEFAULT_PLANT_LINE = 0.4;
/** Days of recent weather used to estimate soil water when there is no wetness record. */
const SPIN_UP_DAYS = 60;
/** Half-width of the day-of-year window for "typical" weather and wetness, days. */
const TYPICAL_HALF_WINDOW = 3;
const MIN_TYPICAL_VALUES = 5;
const MIN_WETNESS_READINGS = 30;

const SOLAR_CONSTANT = 0.082; // MJ m-2 min-1 (FAO-56 eq. 21)
const MM_PER_MJ = 0.408; // MJ m-2 day-1 -> mm day-1 of evaporation (FAO-56 eq. 20)

/** Extraterrestrial radiation, MJ m-2 day-1, from latitude (degrees) and day of year (FAO-56 eq. 21-25). */
export function extraterrestrialRadiation(latDeg: number, doy: number): number {
  const phi = (latDeg * Math.PI) / 180;
  const dr = 1 + 0.033 * Math.cos((2 * Math.PI * doy) / 365);
  const delta = 0.409 * Math.sin((2 * Math.PI * doy) / 365 - 1.39);
  const x = Math.min(1, Math.max(-1, -Math.tan(phi) * Math.tan(delta))); // clamps polar day and night
  const ws = Math.acos(x);
  const ra =
    ((24 * 60) / Math.PI) *
    SOLAR_CONSTANT *
    dr *
    (ws * Math.sin(phi) * Math.sin(delta) + Math.cos(phi) * Math.cos(delta) * Math.sin(ws));
  return Math.max(ra, 0);
}

/** Reference evapotranspiration, mm/day, by the Hargreaves equation (FAO-56 eq. 52). */
export function hargreavesEt0(latDeg: number, doy: number, tmaxC: number, tminC: number): number {
  const tmean = (tmaxC + tminC) / 2;
  const range = Math.max(tmaxC - tminC, 0);
  const et0 = 0.0023 * (tmean + 17.8) * Math.sqrt(range) * extraterrestrialRadiation(latDeg, doy) * MM_PER_MJ;
  return Math.max(et0, 0);
}

/** One day of the bucket: the new water share (0-1) from the old one, rain and evaporation (mm). */
export function stepBucket(share: number, rainMm: number, et0Mm: number, capacityMm: number): number {
  const stress = Math.min(1, share / 0.5);
  const water = share * capacityMm + rainMm * INFILTRATION - et0Mm * stress;
  return Math.min(Math.max(water, 0), capacityMm) / capacityMm;
}

/** Maps root-zone wetness (any units) to 0-1 of the place's own range, 5th to 95th percentile (planting.py _Scale). */
class WetnessScale {
  readonly lo: number;
  readonly hi: number;
  /** True when the 5th and 95th percentile are the same number: the record carries no information. */
  readonly flat: boolean;

  constructor(values: number[]) {
    this.lo = percentile(values, 5);
    const hi = percentile(values, 95);
    this.flat = !(hi > this.lo);
    this.hi = this.flat ? this.lo + 1e-6 : hi;
  }

  share(v: number): number {
    return Math.min(Math.max((v - this.lo) / (this.hi - this.lo), 0), 1);
  }
}

type Typical = { rain: number; tmax: number; tmin: number } | null;

/** Mean rain and temperature for each day of the year over all past years, +/- 3 days. */
function typicalWeather(series: DailySeries): (doy: number) => Typical {
  const blank = () => Array.from({ length: 367 }, () => ({ sum: 0, n: 0 }));
  const rain = blank();
  const tmax = blank();
  const tmin = blank();
  const add = (acc: { sum: number; n: number }[], doy: number, v: number | null) => {
    if (v === null) return;
    acc[doy].sum += v;
    acc[doy].n += 1;
  };
  for (let i = 0; i < series.length; i++) {
    const doy = dayOfYear(series.start + i);
    add(rain, doy, series.precip[i]);
    add(tmax, doy, series.tmax[i]);
    add(tmin, doy, series.tmin[i]);
  }
  const mean = (acc: { sum: number; n: number }[], doy: number): number | null => {
    let sum = 0;
    let n = 0;
    for (let off = -TYPICAL_HALF_WINDOW; off <= TYPICAL_HALF_WINDOW; off++) {
      const d = ((doy - 1 + off + 365) % 365) + 1;
      sum += acc[d].sum;
      n += acc[d].n;
    }
    return n >= MIN_TYPICAL_VALUES ? sum / n : null;
  };
  return (doy) => {
    const r = mean(rain, doy);
    const hi = mean(tmax, doy);
    const lo = mean(tmin, doy);
    return r !== null && hi !== null && lo !== null ? { rain: r, tmax: hi, tmin: lo } : null;
  };
}

/** How the starting soil-water level was found. */
export type StartSource =
  /** The latest NASA POWER root-zone wetness reading, scaled and rolled forward to the first planting day. */
  | "reading"
  /** The latest reading was older than STALE_DAYS: the middle level of past years for the date. */
  | "past-years"
  /** No wetness record: estimated from the last 60 days of rain and temperature. */
  | "recent-weather"
  /** Nothing to estimate it from. */
  | "unknown";

export type BucketPlan = {
  /** Water share (0-1) at the end of each planting day; null where it cannot be estimated. */
  shares: (number | null)[];
  /** The share at the first planting day. */
  currentShare: number | null;
  /** The "enough water to plant" line, 0-1. */
  plantLineShare: number;
  /** False when the line is the default and not the place's own 40th percentile. */
  plantLineFromRecord: boolean;
  startSource: StartSource;
  /** ISO date of the wetness reading the estimate starts from, when there is one. */
  readingDate: string | null;
  /** Days between that reading and the first planting day. */
  readingAgeDays: number | null;
};

export type BucketArgs = {
  lat: number;
  capacityMm: number;
  /** Day number of the first planting day. */
  start: number;
  nDays: number;
  series: DailySeries | null;
  forecast: ForecastLookup;
};

export function planBucket(args: BucketArgs): BucketPlan {
  const { lat, capacityMm, start, nDays, series, forecast } = args;
  const unknown: BucketPlan = {
    shares: new Array<number | null>(nDays).fill(null),
    currentShare: null,
    plantLineShare: DEFAULT_PLANT_LINE,
    plantLineFromRecord: false,
    startSource: "unknown",
    readingDate: null,
    readingAgeDays: null,
  };
  if (!series) return unknown;

  const wetValues = series.wet.filter((v): v is number => v !== null);
  const fitted = wetValues.length >= MIN_WETNESS_READINGS ? new WetnessScale(wetValues) : null;
  const scale = fitted && !fitted.flat ? fitted : null;
  const plantLineShare = scale ? scale.share(percentile(wetValues, SM_PERCENTILE)) : DEFAULT_PLANT_LINE;
  const base = { plantLineShare, plantLineFromRecord: scale !== null };
  const typical = typicalWeather(series);
  const end = start + nDays - 1;

  const indexOf = (day: number): number | null => {
    const i = day - series.start;
    return i >= 0 && i < series.length ? i : null;
  };
  const wetShareAt = (day: number): number | null => {
    const i = indexOf(day);
    const v = i === null ? null : series.wet[i];
    return scale && v !== null ? scale.share(v) : null;
  };

  /** Rain and evaporation (mm) for one day: the forecast, else the record, else typical weather for the date. */
  const weather = (day: number): { rain: number; et0: number } | null => {
    const doy = dayOfYear(day);
    const typ = typical(doy);
    const typEt = typ ? hargreavesEt0(lat, doy, typ.tmax, typ.tmin) : null;
    const fc = forecast(day);
    if (fc && fc.rain !== null) {
      const et =
        fc.et0 ?? (fc.tmax !== null && fc.tmin !== null ? hargreavesEt0(lat, doy, fc.tmax, fc.tmin) : typEt);
      return et === null ? null : { rain: fc.rain, et0: et };
    }
    const i = indexOf(day);
    const obsRain = i === null ? null : series.precip[i];
    if (i !== null && obsRain !== null) {
      const hi = series.tmax[i];
      const lo = series.tmin[i];
      const et = hi !== null && lo !== null ? hargreavesEt0(lat, doy, hi, lo) : typEt;
      return et === null ? null : { rain: obsRain, et0: et };
    }
    return typ && typEt !== null ? { rain: typ.rain, et0: typEt } : null;
  };

  /**
   * The planting days' water shares, from a bucket started on `anchor` with share `init` on that day.
   * A day with its own wetness reading uses it; any other day is stepped from the day before. Once a
   * day cannot be estimated, the later days cannot either.
   */
  const planned = (anchor: number, init: number): (number | null)[] => {
    const out: (number | null)[] = [init];
    let share: number | null = init;
    for (let day = anchor + 1; day <= end; day++) {
      if (share !== null) {
        const observed = wetShareAt(day);
        if (observed !== null) {
          share = observed;
        } else {
          const w = weather(day);
          share = w ? stepBucket(share, w.rain, w.et0, capacityMm) : null;
        }
      }
      out.push(share);
    }
    return out.slice(start - anchor, start - anchor + nDays);
  };

  if (scale) {
    // The latest wetness reading on or before the first planting day.
    let anchor: number | null = null;
    for (let day = Math.min(start, series.start + series.length - 1); day >= series.start; day--) {
      if (wetShareAt(day) !== null) {
        anchor = day;
        break;
      }
    }
    const reading = anchor === null ? null : wetShareAt(anchor);
    if (anchor !== null && reading !== null && start - anchor <= STALE_DAYS) {
      const shares = planned(anchor, reading);
      return {
        ...base,
        shares,
        currentShare: shares[0],
        startSource: "reading",
        readingDate: dayToIso(anchor),
        readingAgeDays: start - anchor,
      };
    }
    // Stale or missing: the middle level of past years for this date, then rolled forward.
    const levels: number[] = [];
    const doy = dayOfYear(start - 1);
    for (let i = 0; i < series.length; i++) {
      const w = series.wet[i];
      if (w === null) continue;
      const gap = Math.abs(dayOfYear(series.start + i) - doy);
      if (Math.min(gap, 365 - gap) <= TYPICAL_HALF_WINDOW) levels.push(scale.share(w));
    }
    const mid = levels.length >= MIN_TYPICAL_VALUES ? median(levels) : null;
    if (mid !== null) {
      const shares = planned(start - 1, mid);
      return {
        ...base,
        shares,
        currentShare: shares[0],
        startSource: "past-years",
        readingDate: anchor === null ? null : dayToIso(anchor),
        readingAgeDays: anchor === null ? null : start - anchor,
      };
    }
  }

  // No usable wetness record: run the bucket over the last 60 days of observed rain and
  // temperature, starting half full, so the level reflects recent weather and not a guess.
  const spinFrom = start - SPIN_UP_DAYS - 1;
  if (indexOf(start - 1) !== null || indexOf(spinFrom) !== null) {
    const shares = planned(spinFrom, 0.5);
    if (shares[0] !== null) {
      return { ...base, shares, currentShare: shares[0], startSource: "recent-weather", readingDate: null, readingAgeDays: null };
    }
  }
  return { ...unknown, ...base };
}
