// Climate summary for one point from NASA POWER daily data. Pure: no I/O, no clock.
// Source of the data (set by the caller): https://power.larc.nasa.gov/docs/services/api/temporal/daily/
//
// Only complete calendar years count (more than 330 non-null days of rain, Tmax and Tmin). The current,
// partial year is left out of every yearly series.

import type { ClimateDaily, ClimateSummary } from "./inputs";
import {
  DRY_MM,
  DRY_SPELL_DAYS,
  FROST_C,
  HEAT_C,
  HEAT_WAVE_DAYS,
  HEAVY_RAIN_MM,
  MIN_FROST_HALF_COVERAGE,
  MIN_FULL_YEARS,
  MIN_MONTH_COVERAGE,
  SPLIT_YEAR,
  daysInMonth,
  daysInYear,
  doyToMonthDay,
  findRuns,
  isLeap,
  leapNeutralDoy,
  mean,
  median,
  monthKey,
  monthsTouchedByRuns,
  olsTrend,
  pctPerDecade,
  prepare,
  quantile,
  trendDirection,
} from "./stats";
import type { Prepared, TrendDirection, TrendFit } from "./stats";

/** Fewest yearly points a trend line is fitted to. */
const MIN_TREND_POINTS = 5;
/** A soil-wetness month counts with this share of its days present (findings.py uses 0.6 for soil moisture). */
const MIN_WET_COVERAGE = 0.6;

// ---------------------------------------------------------------- types

export type FrostDates = {
  /** "MM-DD" */
  median: string;
  /** 10th percentile (the early end). */
  early: string;
  /** 90th percentile (the late end). */
  late: string;
};

export type FrostStats = {
  /** Years (or, south of the equator, July-to-June seasons) with enough Tmin days. */
  years: number;
  yearsWithFrost: number;
  /** Lat < 0: a July-to-June year, so the last spring frost falls in about September or October. */
  southern: boolean;
  /** Typical dates, or null when frost is absent, rare or has no regular spring and fall pattern. */
  spring: FrostDates | null;
  fall: FrostDates | null;
  /** Frost is common and has a regular spring and fall pattern, so spring and fall are set. */
  regular: boolean;
  /** Median frost-free days; 365 when frost never happens. */
  frostFreeDays: number;
  /** Coldest daily minimum in the record, degrees C. */
  coldestNightC: number;
};

export type SeasonPoint = { year: number; value: number };

export type ClimateAnalysis = {
  summary: ClimateSummary;
  /** Last year of the early period; the recent period starts the year after. */
  split: number;
  /** The full years used, ascending. */
  years: number[];
  growingMonths: number[];
  trendMonths: number[];
  /** 12 values, 0-1: share of years with a dry spell overlapping the month. */
  dryAll: number[];
  dryEarly: number[];
  dryRecent: number[];
  /** 12 values, 0-1: share of recent years with a run of 3+ days at or above 32 °C overlapping the month. */
  heatWaveRecent: number[];
  /** Rain summed over the trend months, mm, one point per full year. */
  seasonRain: SeasonPoint[];
  rainMeanMm: number;
  rainFit: TrendFit | null;
  /** Mean heavy-rain days a year in each period (null with fewer than 3 years). */
  heavyEarly: number | null;
  heavyRecent: number | null;
  /** Months (1-12), hottest first, by mean daily Tmax. */
  hottestMonths: number[];
  frost: FrostStats | null;
};

// ---------------------------------------------------------------- helpers

function normalizeMonths(months: number[], fallback: number[]): number[] {
  const ms = [...new Set(months.filter((m) => Number.isInteger(m) && m >= 1 && m <= 12))].sort((a, b) => a - b);
  return ms.length > 0 ? ms : fallback;
}

const ALL_MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/**
 * A season that crosses the new year (for example November to March) belongs to the calendar year
 * it starts in. `start` is its first month; months before it fall in the following calendar year.
 */
function seasonPlan(ms: number[]): { start: number; wraps: boolean } {
  if (ms.length === 12) return { start: 1, wraps: false };
  const set = new Set(ms);
  if (ms[ms.length - 1] - ms[0] === ms.length - 1) return { start: ms[0], wraps: false };
  const starts = ms.filter((m) => !set.has(m === 1 ? 12 : m - 1));
  if (starts.length === 1) return { start: starts[0], wraps: true };
  return { start: ms[0], wraps: false };
}

/** Last year of the early period: SPLIT_YEAR when each period has 3+ full years, else the median year. */
export function chooseSplit(years: number[]): number {
  const early = years.filter((y) => y <= SPLIT_YEAR).length;
  if (early >= 3 && years.length - early >= 3) return SPLIT_YEAR;
  return years[Math.floor((years.length - 1) / 2)];
}

type MonthAgg = { pN: number; pSum: number; xN: number; xSum: number; wN: number; wSum: number };
type YearAgg = { pN: number; pSum: number; xN: number; hot: number; heavy: number };

type Aggregates = {
  month: Map<number, MonthAgg>;
  year: Map<number, YearAgg>;
  yearSet: Set<number>;
};

/** One pass over the days of the chosen years. */
function aggregate(p: Prepared, years: number[]): Aggregates {
  const yearSet = new Set(years);
  const month = new Map<number, MonthAgg>();
  const year = new Map<number, YearAgg>();
  for (let k = 0; k < p.n; k += 1) {
    const y = p.year[k];
    if (!yearSet.has(y)) continue;
    const key = monthKey(y, p.month[k]);
    let m = month.get(key);
    if (!m) {
      m = { pN: 0, pSum: 0, xN: 0, xSum: 0, wN: 0, wSum: 0 };
      month.set(key, m);
    }
    let a = year.get(y);
    if (!a) {
      a = { pN: 0, pSum: 0, xN: 0, hot: 0, heavy: 0 };
      year.set(y, a);
    }
    const r = p.precip[k];
    if (r !== null) {
      m.pN += 1;
      m.pSum += r;
      a.pN += 1;
      a.pSum += r;
      if (r >= HEAVY_RAIN_MM) a.heavy += 1;
    }
    const x = p.tmax[k];
    if (x !== null) {
      m.xN += 1;
      m.xSum += x;
      a.xN += 1;
      if (x >= HEAT_C) a.hot += 1;
    }
    const w = p.wet[k];
    if (w !== null) {
      m.wN += 1;
      m.wSum += w;
    }
  }
  return { month, year, yearSet };
}

const rainOfMonth = (g: MonthAgg, dim: number): number | null =>
  g.pN / dim >= MIN_MONTH_COVERAGE ? (g.pSum * dim) / g.pN : null;
const tmaxOfMonth = (g: MonthAgg, dim: number): number | null =>
  g.xN / dim >= MIN_MONTH_COVERAGE ? g.xSum / g.xN : null;
const wetOfMonth = (g: MonthAgg, dim: number): number | null =>
  g.wN / dim >= MIN_WET_COVERAGE ? g.wSum / g.wN : null;

/** Mean of a monthly value over the years that have it, for each of the 12 months. Months with no year give null. */
function monthlyClimatology(
  agg: Aggregates,
  years: number[],
  pick: (g: MonthAgg, dim: number) => number | null,
): (number | null)[] {
  const out: (number | null)[] = [];
  for (let m = 1; m <= 12; m += 1) {
    const vals: number[] = [];
    for (const y of years) {
      const g = agg.month.get(monthKey(y, m));
      const v = g ? pick(g, daysInMonth(y, m)) : null;
      if (v !== null) vals.push(v);
    }
    out.push(mean(vals));
  }
  return out;
}

/** One value per season-year: the months summed (rain) or averaged (wetness). A season with a missing month is skipped. */
function seasonSeries(
  agg: Aggregates,
  years: number[],
  months: number[],
  pick: (g: MonthAgg, dim: number) => number | null,
  combine: "sum" | "mean",
): SeasonPoint[] {
  const plan = seasonPlan(months);
  const out: SeasonPoint[] = [];
  for (const y of years) {
    if (plan.wraps && !agg.yearSet.has(y + 1)) continue;
    const vals: number[] = [];
    let ok = true;
    for (const m of months) {
      const yy = y + (plan.wraps && m < plan.start ? 1 : 0);
      const g = agg.month.get(monthKey(yy, m));
      const v = g ? pick(g, daysInMonth(yy, m)) : null;
      if (v === null) {
        ok = false;
        break;
      }
      vals.push(v);
    }
    if (!ok) continue;
    const sum = vals.reduce((a, b) => a + b, 0);
    out.push({ year: y, value: combine === "sum" ? sum : sum / vals.length });
  }
  return out;
}

/** Share of years (of those with a well-covered month) in which a qualifying run touches the month. */
function shareByMonth(years: number[], valid: (y: number, m: number) => boolean, hit: Set<number>): number[] {
  const out: number[] = [];
  for (let m = 1; m <= 12; m += 1) {
    let n = 0;
    let h = 0;
    for (const y of years) {
      if (!valid(y, m)) continue;
      n += 1;
      if (hit.has(monthKey(y, m))) h += 1;
    }
    out.push(n > 0 ? h / n : 0);
  }
  return out;
}

function meanOver(values: number[], months: number[]): number {
  const v = months.map((m) => values[m - 1]);
  return v.reduce((a, b) => a + b, 0) / v.length;
}

// ---------------------------------------------------------------- frost

type Half = { n: number; expected: number; frostDoys: number[] };

/**
 * Frost dates from daily Tmin at or below 0 °C. North of the equator the year is January to December:
 * the last spring frost is the last frost day in January-June, the first fall frost the first in July-December.
 * South of it the year runs July to June: the last spring frost is the last frost day in July-December
 * (September or October) and the first fall frost the first frost day in January-June of the next year.
 * Null when no year has enough Tmin days.
 */
export function computeFrost(p: Prepared, lat: number): FrostStats | null {
  const southern = lat < 0;
  const halves = new Map<number, [Half, Half]>();
  let coldest = Infinity;
  for (let k = 0; k < p.n; k += 1) {
    const t = p.tmin[k];
    if (t === null) continue;
    const y = p.year[k];
    let h = halves.get(y);
    if (!h) {
      h = [
        { n: 0, expected: isLeap(y) ? 182 : 181, frostDoys: [] },
        { n: 0, expected: 184, frostDoys: [] },
      ];
      halves.set(y, h);
    }
    const half = h[p.month[k] <= 6 ? 0 : 1];
    half.n += 1;
    if (t <= FROST_C) half.frostDoys.push(leapNeutralDoy(p.month[k], p.day[k]));
    if (t < coldest) coldest = t;
  }
  const complete = (h: Half | undefined): h is Half => !!h && h.n >= MIN_FROST_HALF_COVERAGE * h.expected;

  type Pair = { spring: number | null; fall: number | null; free: number };
  const pairs: Pair[] = [];
  for (const y of [...halves.keys()].sort((a, b) => a - b)) {
    const cur = halves.get(y);
    if (!southern) {
      if (!cur || !complete(cur[0]) || !complete(cur[1])) continue;
      const spring = cur[0].frostDoys.length > 0 ? cur[0].frostDoys[cur[0].frostDoys.length - 1] : null;
      const fall = cur[1].frostDoys.length > 0 ? cur[1].frostDoys[0] : null;
      pairs.push({ spring, fall, free: (fall ?? 366) - (spring ?? 0) - 1 });
    } else {
      const next = halves.get(y + 1);
      if (!cur || !next || !complete(cur[1]) || !complete(next[0])) continue;
      const spring = cur[1].frostDoys.length > 0 ? cur[1].frostDoys[cur[1].frostDoys.length - 1] : null;
      const fall = next[0].frostDoys.length > 0 ? next[0].frostDoys[0] : null;
      // From the last spring frost in year Y to the first fall frost in Y+1; with no frost in a half the window
      // runs to that half's edge (1 July is day 182, 30 June day 181).
      pairs.push({ spring, fall, free: 365 - (spring ?? 181) + (fall ?? 182) - 1 });
    }
  }
  if (pairs.length === 0) return null;

  const used = pairs.length;
  const withFrost = pairs.filter((q) => q.spring !== null || q.fall !== null).length;
  const springs = pairs.flatMap((q) => (q.spring !== null ? [q.spring] : []));
  const falls = pairs.flatMap((q) => (q.fall !== null ? [q.fall] : []));
  const regular = withFrost / used >= 0.2 && springs.length >= 0.5 * used && falls.length >= 0.5 * used;
  const dates = (xs: number[]): FrostDates => ({
    median: doyToMonthDay(quantile(xs, 0.5) ?? 0),
    early: doyToMonthDay(quantile(xs, 0.1) ?? 0),
    late: doyToMonthDay(quantile(xs, 0.9) ?? 0),
  });
  const freeMedian = median(pairs.map((q) => q.free));
  return {
    years: used,
    yearsWithFrost: withFrost,
    southern,
    spring: regular ? dates(springs) : null,
    fall: regular ? dates(falls) : null,
    regular,
    frostFreeDays: withFrost === 0 || freeMedian === null ? 365 : Math.round(freeMedian),
    coldestNightC: Number.isFinite(coldest) ? coldest : 0,
  };
}

// ---------------------------------------------------------------- the analysis

/**
 * Everything the five findings need, plus the public ClimateSummary. Null when fewer than 5 full years
 * of rain and temperature are on file.
 */
export function analyzeClimate(
  climate: ClimateDaily,
  growingMonths: number[],
  trendMonths: number[],
  lat: number,
): ClimateAnalysis | null {
  const p = prepare(climate);
  const years = p.fullYears;
  if (years.length < MIN_FULL_YEARS) return null;

  const growing = normalizeMonths(growingMonths, ALL_MONTHS);
  const trend = normalizeMonths(trendMonths, growing);
  const agg = aggregate(p, years);

  const monthlyRain = monthlyClimatology(agg, years, rainOfMonth);
  const monthlyTmax = monthlyClimatology(agg, years, tmaxOfMonth);
  if (monthlyRain.some((v) => v === null) || monthlyTmax.some((v) => v === null)) return null;
  const monthlyRainMm = monthlyRain as number[];
  const monthlyTmaxC = monthlyTmax as number[];

  const yearly = (pick: (a: YearAgg, y: number) => number): number[] => years.map((y) => pick(agg.year.get(y)!, y));
  const annualRainMm = mean(yearly((a, y) => (a.pSum * daysInYear(y)) / a.pN)) ?? 0;
  const heatDays = yearly((a, y) => (a.hot * daysInYear(y)) / a.xN);
  const heavyDays = yearly((a, y) => (a.heavy * daysInYear(y)) / a.pN);

  const split = chooseSplit(years);
  const earlyYears = years.filter((y) => y <= split);
  const recentYears = years.filter((y) => y > split);
  const periodMean = (vals: number[], pick: (y: number) => boolean): number | null => {
    const v = vals.filter((_, i) => pick(years[i]));
    return v.length >= 3 ? mean(v) : null;
  };

  // Dry spells (10+ days under 1 mm) and heat waves (3+ days at or above 32 °C): every month a run overlaps.
  const dryHit = monthsTouchedByRuns(p, findRuns(p.precip, p.dayNum, (v) => v < DRY_MM, DRY_SPELL_DAYS));
  const heatHit = monthsTouchedByRuns(p, findRuns(p.tmax, p.dayNum, (v) => v >= HEAT_C, HEAT_WAVE_DAYS));
  const wellRained = (y: number, m: number): boolean => {
    const g = agg.month.get(monthKey(y, m));
    return !!g && g.pN / daysInMonth(y, m) >= MIN_MONTH_COVERAGE;
  };
  const wellMeasured = (y: number, m: number): boolean => {
    const g = agg.month.get(monthKey(y, m));
    return !!g && g.xN / daysInMonth(y, m) >= MIN_MONTH_COVERAGE;
  };
  const dryAll = shareByMonth(years, wellRained, dryHit);
  const dryEarly = shareByMonth(earlyYears, wellRained, dryHit);
  const dryRecent = shareByMonth(recentYears, wellRained, dryHit);
  const heatWaveRecent = shareByMonth(recentYears, wellMeasured, heatHit);

  const dryShare = meanOver(dryAll, growing);
  const earlyMean = meanOver(dryEarly, growing);
  const recentMean = meanOver(dryRecent, growing);
  const dryChange = earlyYears.length >= 3 && recentYears.length >= 3 && earlyMean > 0 ? recentMean / earlyMean : null;

  // Rain over the trend months, one point per full year, and its trend.
  const seasonRain = seasonSeries(agg, years, trend, rainOfMonth, "sum");
  const rainMeanMm = mean(seasonRain.map((s) => s.value)) ?? 0;
  const rainFit =
    seasonRain.length >= MIN_TREND_POINTS
      ? olsTrend(
          seasonRain.map((s) => s.year),
          seasonRain.map((s) => s.value),
        )
      : null;
  const rainDir: TrendDirection | null = rainFit ? trendDirection(rainFit, rainMeanMm) : null;

  // Root-zone wetness (GWETROOT) over the growing months.
  const wetSeries = seasonSeries(agg, years, growing, wetOfMonth, "mean");
  const wetMean = mean(wetSeries.map((s) => s.value)) ?? 0;
  const wetFit =
    wetSeries.length >= MIN_TREND_POINTS
      ? olsTrend(
          wetSeries.map((s) => s.year),
          wetSeries.map((s) => s.value),
        )
      : null;
  const wetDir: TrendDirection | null = wetFit ? trendDirection(wetFit, wetMean) : null;

  const frost = computeFrost(p, lat);
  const hottestMonths = [...ALL_MONTHS].sort((a, b) => monthlyTmaxC[b - 1] - monthlyTmaxC[a - 1]);

  const summary: ClimateSummary = {
    firstYear: years[0],
    lastYear: years[years.length - 1],
    years: years.length,
    annualRainMm,
    growingRainMm: growing.reduce((s, m) => s + monthlyRainMm[m - 1], 0),
    monthlyRainMm,
    monthlyTmaxC,
    drySpellShareByMonth: dryAll,
    dryShare,
    dryChange,
    heatDaysPerYear: mean(heatDays) ?? 0,
    heavyRainDaysPerYear: mean(heavyDays) ?? 0,
    rainTrendPctPerDecade: rainFit ? pctPerDecade(rainFit, rainMeanMm) : null,
    rainTrendDir: rainDir,
    soilWetTrendPctPerDecade: wetFit ? pctPerDecade(wetFit, wetMean) : null,
    soilWetTrendDir: wetDir,
    frostFreeDays: frost ? frost.frostFreeDays : null,
    lastSpringFrost: frost?.spring?.median ?? null,
    firstFallFrost: frost?.fall?.median ?? null,
    firstFallFrostEarly: frost?.fall?.early ?? null,
  };

  return {
    summary,
    split,
    years,
    growingMonths: growing,
    trendMonths: trend,
    dryAll,
    dryEarly,
    dryRecent,
    heatWaveRecent,
    seasonRain,
    rainMeanMm,
    rainFit,
    heavyEarly: periodMean(heavyDays, (y) => y <= split),
    heavyRecent: periodMean(heavyDays, (y) => y > split),
    hottestMonths,
    frost,
  };
}

/**
 * Climate summary for one point. Null with fewer than 5 full years of data.
 * Frost for lat < 0 uses a July-to-June year (the spring frost falls in September or October).
 */
export function summarizeClimate(
  climate: ClimateDaily,
  growingMonths: number[],
  trendMonths: number[],
  lat: number,
): ClimateSummary | null {
  return analyzeClimate(climate, growingMonths, trendMonths, lat)?.summary ?? null;
}

/**
 * Mean rain per calendar month (mm), January to December, over the full years on file. With no full year
 * it uses every well-covered month there is. A month with no data at all is 0.
 */
export function monthlyRainClimatology(climate: ClimateDaily): number[] {
  const p = prepare(climate);
  const years = p.fullYears.length > 0 ? p.fullYears : [...p.years.keys()].sort((a, b) => a - b);
  const agg = aggregate(p, years);
  return monthlyClimatology(agg, years, rainOfMonth).map((v) => v ?? 0);
}
