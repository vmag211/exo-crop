// Statistics helpers and thresholds for the live analysis. Pure functions, no I/O, no clock.
// Constants mirror pipeline/analysis/findings.py so the live and the frozen findings agree.

import type { ClimateDaily } from "./inputs";

// ---------------------------------------------------------------- thresholds (from findings.py)

/** A day is dry when it has less than this much rain, mm. */
export const DRY_MM = 1;
/** A dry spell is this many dry days in a row. */
export const DRY_SPELL_DAYS = 10;
/** A hot day: Tmax at or above this, degrees C (about 90 °F). */
export const HEAT_C = 32;
/** A heat wave: this many hot days in a row. */
export const HEAT_WAVE_DAYS = 3;
/** A heavy-rain day, mm (about 1 inch). */
export const HEAVY_RAIN_MM = 25;
/** Frost: Tmin at or below this, degrees C (32 °F). */
export const FROST_C = 0;
/** Last year of the "early" period. The recent period starts the year after. */
export const SPLIT_YEAR = 2010;

/** Bare-soil erosion potential, t/ha/yr. */
export const EROSION_MEDIUM = 25;
export const EROSION_HIGH = 75;
export const USLE_UNIT_LENGTH_M = 22.13;
/** (ton acre h)/(hundreds acre ft tonf in) -> t ha h/(ha MJ mm). */
export const K_US_TO_SI = 0.1317;
/** Used only when slope or soil is missing; the finding says so and lowers its confidence. */
export const DEFAULT_SLOPE_PCT = 3;
export const DEFAULT_K_US = 0.28;

/** Frost-free days at or above this give low frost risk, at or above FROST_MEDIUM_DAYS medium, else high. */
export const FROST_LOW_DAYS = 200;
export const FROST_MEDIUM_DAYS = 150;

// ---------------------------------------------------------------- data rules

/** A calendar year counts only with more non-null days than this (of rain, Tmax and Tmin each). */
export const FULL_YEAR_MIN_DAYS = 330;
/** ...and with at least this many date entries, so a year cut short in December cannot qualify. */
export const FULL_YEAR_MIN_ENTRIES = 360;
export const MIN_FULL_YEARS = 5;
/** A month counts when at least this share of its days has a value. */
export const MIN_MONTH_COVERAGE = 0.8;
/** A half-year counts for frost when at least this share of its days has a Tmin. */
export const MIN_FROST_HALF_COVERAGE = 0.9;
/** A fitted trend smaller than this (% of the mean per decade) is called flat. */
export const FLAT_TREND_PCT = 3;
/** A trend with a p-value at or above this is called flat (findings.py: "no clear trend"). */
export const TREND_FLAT_P = 0.2;
/** A trend with a p-value below this is a "clear trend". */
export const TREND_CLEAR_P = 0.05;

// ---------------------------------------------------------------- calendar

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function isLeap(y: number): boolean {
  return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
}

export function daysInMonth(y: number, m: number): number {
  return m === 2 && isLeap(y) ? 29 : DAYS_IN_MONTH[m - 1];
}

export function daysInYear(y: number): number {
  return isLeap(y) ? 366 : 365;
}

/** Days since 1970-01-01 for a civil date (Howard Hinnant's algorithm). No Date object involved. */
export function dayNumber(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** Parses "YYYY-MM-DD" (a longer ISO stamp or "YYYYMMDD" also works). Null when it is not a real date. */
export function parseIsoDate(s: string): { y: number; m: number; d: number } | null {
  const a = /^(\d{4})-(\d{2})-(\d{2})/.exec(s) ?? /^(\d{4})(\d{2})(\d{2})$/.exec(s);
  if (!a) return null;
  const y = Number(a[1]);
  const m = Number(a[2]);
  const d = Number(a[3]);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}

/** Day of year on a 365-day scale: 1 January is 1, and 29 February counts as 28 February. */
export function leapNeutralDoy(m: number, d: number): number {
  let before = 0;
  for (let i = 0; i < m - 1; i += 1) before += DAYS_IN_MONTH[i];
  return before + Math.min(d, DAYS_IN_MONTH[m - 1]);
}

/** Inverse of leapNeutralDoy, as "MM-DD". */
export function doyToMonthDay(doy: number): string {
  let left = Math.min(365, Math.max(1, Math.round(doy)));
  for (let i = 0; i < 12; i += 1) {
    if (left <= DAYS_IN_MONTH[i]) return `${String(i + 1).padStart(2, "0")}-${String(left).padStart(2, "0")}`;
    left -= DAYS_IN_MONTH[i];
  }
  return "12-31";
}

// ---------------------------------------------------------------- numbers

export function mean(xs: number[]): number | null {
  if (xs.length === 0) return null;
  let s = 0;
  for (const x of xs) s += x;
  return s / xs.length;
}

/** Linear-interpolated quantile (the same rule as findings.py `_quantile`). q is 0-1. Null for no values. */
export function quantile(xs: number[], q: number): number | null {
  if (xs.length === 0) return null;
  if (xs.length === 1) return xs[0];
  const s = [...xs].sort((a, b) => a - b);
  const pos = q * (s.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.min(lo + 1, s.length - 1);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

export function median(xs: number[]): number | null {
  return quantile(xs, 0.5);
}

export function round(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

// ---------------------------------------------------------------- trend (ordinary least squares)

export type TrendFit = {
  n: number;
  slope: number;
  intercept: number;
  /** slope * 10, in the unit of y per decade (x is in years). */
  slopePerDecade: number;
  /** Two-sided p-value of the slope (Student t). */
  pValue: number;
};

export type TrendDirection = "up" | "down" | "flat";

/** OLS trend with a t-test p-value. Null with fewer than 3 points or when every x is the same. */
export function olsTrend(xs: number[], ys: number[]): TrendFit | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return null;
  const mx = (xs.slice(0, n).reduce((a, b) => a + b, 0)) / n;
  const my = (ys.slice(0, n).reduce((a, b) => a + b, 0)) / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let i = 0; i < n; i += 1) {
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
    sxy += (xs[i] - mx) * (ys[i] - my);
  }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const df = n - 2;
  let resid = 0;
  for (let i = 0; i < n; i += 1) resid += (ys[i] - (intercept + slope * xs[i])) ** 2;
  let pValue: number;
  if (resid <= 1e-12 * Math.max(syy, 1e-300) || df === 0) {
    pValue = slope !== 0 ? 0 : 1;
  } else {
    const se = Math.sqrt(resid / df / sxx);
    pValue = tTwoSidedP(slope / se, df);
  }
  return { n, slope, intercept, slopePerDecade: slope * 10, pValue };
}

/**
 * Direction used everywhere a trend is named. A fitted change is "flat" when it is smaller than
 * FLAT_TREND_PCT of the mean per decade, or not distinguishable from year-to-year noise (p at or above
 * TREND_FLAT_P, the rule in findings.py). Honest by design: 25 years of rain is noisy.
 */
export function trendDirection(fit: TrendFit, meanValue: number): TrendDirection {
  if (fit.slope === 0 || fit.pValue >= TREND_FLAT_P) return "flat";
  const pct = meanValue !== 0 ? (fit.slopePerDecade / Math.abs(meanValue)) * 100 : 0;
  if (Math.abs(pct) < FLAT_TREND_PCT) return "flat";
  return fit.slope > 0 ? "up" : "down";
}

export function pctPerDecade(fit: TrendFit, meanValue: number): number | null {
  if (meanValue === 0) return null;
  return (fit.slopePerDecade / Math.abs(meanValue)) * 100;
}

/** Two-sided p-value of Student's t: I_{df/(df+t^2)}(df/2, 1/2). */
export function tTwoSidedP(t: number, df: number): number {
  if (df <= 0) return 1;
  const x = df / (df + t * t);
  return Math.max(0, Math.min(1, betaInc(df / 2, 0.5, x)));
}

const LANCZOS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];

function lgamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  const z = x - 1;
  let a = LANCZOS[0];
  const t = z + 7.5;
  for (let i = 1; i < 9; i += 1) a += LANCZOS[i] / (z + i);
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Regularized incomplete beta I_x(a, b) (continued fraction, as in harmonize.py). */
function betaInc(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const lnFront = lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log1p(-x);
  if (x < (a + 1) / (a + b + 2)) return (Math.exp(lnFront) * betaCf(a, b, x)) / a;
  return 1 - (Math.exp(lnFront) * betaCf(b, a, 1 - x)) / b;
}

function betaCf(a: number, b: number, x: number): number {
  const tiny = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  d = 1 / (Math.abs(d) > tiny ? d : tiny);
  let h = d;
  for (let m = 1; m <= 300; m += 1) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    d = 1 / (Math.abs(d) > tiny ? d : tiny);
    c = 1 + aa / c;
    c = Math.abs(c) > tiny ? c : tiny;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    d = 1 / (Math.abs(d) > tiny ? d : tiny);
    c = 1 + aa / c;
    c = Math.abs(c) > tiny ? c : tiny;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < 3e-14) break;
  }
  return h;
}

// ---------------------------------------------------------------- prepared daily data

export type YearInfo = { entries: number; precip: number; tmax: number; tmin: number };

/** ClimateDaily cleaned, sorted by date and with per-year completeness worked out once. */
export type Prepared = {
  n: number;
  year: number[];
  month: number[];
  day: number[];
  /** Days since 1970-01-01; consecutive days differ by exactly 1. */
  dayNum: number[];
  precip: (number | null)[];
  tmax: (number | null)[];
  tmin: (number | null)[];
  wet: (number | null)[];
  years: Map<number, YearInfo>;
  /** Years with more than FULL_YEAR_MIN_DAYS non-null days of rain, Tmax and Tmin; ascending. */
  fullYears: number[];
};

function clean(v: number | null | undefined): number | null {
  // POWER's fill value is -999; real temperatures never come near it.
  return typeof v === "number" && Number.isFinite(v) && v > -990 ? v : null;
}

const cache = new WeakMap<ClimateDaily, Prepared>();

export function prepare(c: ClimateDaily): Prepared {
  const hit = cache.get(c);
  if (hit) return hit;
  const len = Math.min(c.dates.length, c.precipMm.length, c.tmaxC.length, c.tminC.length);
  type Row = { y: number; m: number; d: number; num: number; i: number };
  const rows: Row[] = [];
  for (let i = 0; i < len; i += 1) {
    const p = parseIsoDate(c.dates[i]);
    if (p) rows.push({ ...p, num: dayNumber(p.y, p.m, p.d), i });
  }
  rows.sort((a, b) => a.num - b.num || a.i - b.i);
  // Duplicate dates: the last one wins.
  const uniq: Row[] = [];
  for (const r of rows) {
    if (uniq.length > 0 && uniq[uniq.length - 1].num === r.num) uniq[uniq.length - 1] = r;
    else uniq.push(r);
  }
  const out: Prepared = {
    n: uniq.length,
    year: uniq.map((r) => r.y),
    month: uniq.map((r) => r.m),
    day: uniq.map((r) => r.d),
    dayNum: uniq.map((r) => r.num),
    precip: uniq.map((r) => {
      const v = clean(c.precipMm[r.i]);
      return v !== null && v < 0 ? null : v;
    }),
    tmax: uniq.map((r) => clean(c.tmaxC[r.i])),
    tmin: uniq.map((r) => clean(c.tminC[r.i])),
    wet: uniq.map((r) => {
      const v = clean(c.rootWetness[r.i]);
      return v !== null && (v < 0 || v > 1) ? null : v;
    }),
    years: new Map(),
    fullYears: [],
  };
  for (let k = 0; k < out.n; k += 1) {
    const y = out.year[k];
    let info = out.years.get(y);
    if (!info) {
      info = { entries: 0, precip: 0, tmax: 0, tmin: 0 };
      out.years.set(y, info);
    }
    info.entries += 1;
    if (out.precip[k] !== null) info.precip += 1;
    if (out.tmax[k] !== null) info.tmax += 1;
    if (out.tmin[k] !== null) info.tmin += 1;
  }
  out.fullYears = [...out.years]
    .filter(
      ([, i]) =>
        i.entries >= FULL_YEAR_MIN_ENTRIES &&
        i.precip > FULL_YEAR_MIN_DAYS &&
        i.tmax > FULL_YEAR_MIN_DAYS &&
        i.tmin > FULL_YEAR_MIN_DAYS,
    )
    .map(([y]) => y)
    .sort((a, b) => a - b);
  cache.set(c, out);
  return out;
}

// ---------------------------------------------------------------- runs

/**
 * Index ranges [start, end] (inclusive) of runs of at least `minLen` consecutive calendar days whose
 * value passes `test`. A missing day or a gap in the dates ends a run: a spell we cannot see is never counted.
 */
export function findRuns(
  values: (number | null)[],
  dayNum: number[],
  test: (v: number) => boolean,
  minLen: number,
): [number, number][] {
  const runs: [number, number][] = [];
  let start = -1;
  const close = (end: number) => {
    if (start >= 0 && end - start + 1 >= minLen) runs.push([start, end]);
    start = -1;
  };
  for (let i = 0; i < values.length; i += 1) {
    const v = values[i];
    const ok = v !== null && test(v);
    if (ok && start >= 0 && dayNum[i] === dayNum[i - 1] + 1) continue;
    if (start >= 0) close(i - 1);
    if (ok) start = i;
  }
  close(values.length - 1);
  return runs;
}

/** Keys (year * 12 + month - 1) of every calendar month a qualifying run overlaps. */
export function monthsTouchedByRuns(p: Prepared, runs: [number, number][]): Set<number> {
  const keys = new Set<number>();
  for (const [s, e] of runs) {
    for (let i = s; i <= e; i += 1) keys.add(p.year[i] * 12 + p.month[i] - 1);
  }
  return keys;
}

export const monthKey = (year: number, month: number): number => year * 12 + month - 1;
