// Look-alike seasons: the analog baseline for planting risk, ported from pipeline/model/baseline.py
// and the event definition in pipeline/model/dataset.py. Pure, no I/O.
//
// The question for each day: "if I sow on this day, will a damaging dry spell (10 or more
// consecutive days under 1 mm of rain) START within 30 days?" Past years answer it: for a target
// day of the year, take every past day within +/- 7 days that counted as a sowing start, label it
// by whether a dry spell followed, and report the share of past YEARS in which it did. Each year
// counts once (the share of its own sowing days that failed), so a wet year with many sowing days
// does not outvote a dry year with one. The result is shrunk toward the place's all-season rate
// with two pseudo-years (PRIOR_YEARS) so two analog years cannot report 0% or 100%. When no day in
// the window counts as a sowing start (a dry season), every day in the window is used instead and
// the result says so.
//
// Thresholds and their sources (the same as the Python reference):
//   * dry day < 1 mm: ETCCDI consecutive-dry-days index, https://etccdi.pacificclimate.org/list_27_indices.shtml
//   * dry spell >= 10 days starting within 30 days of sowing: the "false start" of Sivakumar 1988,
//     Agric. For. Meteorol. 42:295-305 and Marteau et al. 2011, Agric. For. Meteorol. 151:1356-1369
//   * sowing start: 20 mm of rain in the last 7 days AND root-zone wetness at or above the place's
//     40th percentile (Sivakumar 1988 uses 20 mm in 3 days; the 7-day form is looser).

import { dayOfYear, doyDistance, yearOf } from "./calendar";
import { percentile, type DailySeries } from "./series";

export const WINDOW_DAYS = 7;
export const PRIOR_YEARS = 2;
export const MIN_YEARS = 3;

export const DRY_DAY_MM = 1;
export const DRY_SPELL_DAYS = 10;
export const HORIZON_DAYS = 30;
export const RAIN_WINDOW_DAYS = 7;
export const RAIN_TRIGGER_MM = 20;
export const SM_PERCENTILE = 40;
const HISTORY_DAYS = 60;
/** Fewer wetness readings than this and the wetness test is skipped (rain-only start). */
const MIN_WETNESS_READINGS = 30;

export type Sample = {
  year: number;
  doy: number;
  /** The day counted as a sowing start (enough rain, wet enough soil). */
  triggered: boolean;
  /** 1 when a dry spell began within HORIZON_DAYS after this day. */
  label: 0 | 1;
};

/** 1 if a run of DRY_SPELL_DAYS days under DRY_DAY_MM STARTS within HORIZON_DAYS after day i; null if the rain record cannot tell. */
export function dryLabel(rain: readonly (number | null)[], i: number): 0 | 1 | null {
  const last = i + HORIZON_DAYS + DRY_SPELL_DAYS - 1;
  if (last >= rain.length) return null;
  let run = 0;
  for (let j = i + 1; j <= last; j++) {
    const v = rain[j];
    if (v === null) return null;
    if (v < DRY_DAY_MM) {
      run += 1;
      if (run >= DRY_SPELL_DAYS && j - run + 1 <= i + HORIZON_DAYS) return 1;
    } else {
      run = 0;
    }
  }
  return 0;
}

/** Rain over the RAIN_WINDOW_DAYS days ending at i; null when any day is missing or out of range. */
function rainSum(rain: readonly (number | null)[], i: number): number | null {
  if (i - RAIN_WINDOW_DAYS + 1 < 0 || i >= rain.length) return null;
  let total = 0;
  for (let j = i - RAIN_WINDOW_DAYS + 1; j <= i; j++) {
    const v = rain[j];
    if (v === null) return null;
    total += v;
  }
  return total;
}

/** The place's own wetness threshold for "wet enough to sow", or null when there is no wetness record. */
export function wetnessThreshold(series: DailySeries): number | null {
  const values = series.wet.filter((v): v is number => v !== null);
  return values.length >= MIN_WETNESS_READINGS ? percentile(values, SM_PERCENTILE) : null;
}

/**
 * One sample per day that has a complete rain record for the 39 days that follow it. Like
 * dataset.py, the first 59 days of the record are skipped (the trained model there needs 60 days of
 * history); keeping that start makes this port agree with the Python baseline to the last digit.
 */
export function buildSamples(series: DailySeries): Sample[] {
  const theta = wetnessThreshold(series);
  const samples: Sample[] = [];
  for (let i = HISTORY_DAYS - 1; i < series.length; i++) {
    const label = dryLabel(series.precip, i);
    if (label === null) continue;
    const r7 = rainSum(series.precip, i);
    let triggered = r7 !== null && r7 >= RAIN_TRIGGER_MM;
    if (triggered && theta !== null) {
      const w = series.wet[i];
      triggered = w !== null && w >= theta;
    }
    const day = series.start + i;
    samples.push({ year: yearOf(day), doy: dayOfYear(day), triggered, label });
  }
  return samples;
}

export type BaselineResult = {
  /** 0 to 1: the shrunk share of analog years that met a dry spell. */
  risk: number;
  /** Years that met a dry spell (a fraction when a year was mixed). */
  falseYears: number;
  nYears: number;
  nTriggers: number;
  /** False when no day in the window counted as a sowing start and every day was used. */
  usedTriggers: boolean;
  lowConfidence: boolean;
};

export class AnalogBaseline {
  readonly samples: Sample[];
  /** The all-season share of sowing starts followed by a dry spell (every day if there were no starts). */
  readonly overallRate: number;
  /** How many distinct calendar years the samples cover. */
  readonly recordYears: number;

  constructor(samples: Sample[]) {
    this.samples = samples;
    const pool = samples.some((s) => s.triggered) ? samples.filter((s) => s.triggered) : samples;
    this.overallRate = pool.length > 0 ? pool.reduce((sum, s) => sum + s.label, 0) / pool.length : 0;
    this.recordYears = new Set(samples.map((s) => s.year)).size;
  }

  /**
   * Analog years for a day of the year. A sample near the new year belongs to the year of the
   * target date, so a December start and the January after it are one season, not two.
   */
  private byYear(doy: number, triggeredOnly: boolean): Map<number, number[]> {
    const years = new Map<number, number[]>();
    for (const s of this.samples) {
      if (triggeredOnly && !s.triggered) continue;
      if (doyDistance(s.doy, doy) > WINDOW_DAYS) continue;
      const key = s.year + (s.doy - doy > 182 ? 1 : doy - s.doy > 182 ? -1 : 0);
      const labels = years.get(key);
      if (labels) labels.push(s.label);
      else years.set(key, [s.label]);
    }
    return years;
  }

  predict(doy: number): BaselineResult {
    let years = this.byYear(doy, true);
    const usedTriggers = years.size > 0;
    if (!usedTriggers) years = this.byYear(doy, false);
    let nTriggers = 0;
    let falseYears = 0;
    for (const labels of years.values()) {
      nTriggers += labels.length;
      falseYears += labels.reduce((a, b) => a + b, 0) / labels.length;
    }
    const n = years.size;
    const risk = (falseYears + PRIOR_YEARS * this.overallRate) / (n + PRIOR_YEARS);
    return {
      risk: Math.min(Math.max(risk, 0), 1),
      falseYears,
      nYears: n,
      nTriggers,
      usedTriggers,
      lowConfidence: n < MIN_YEARS,
    };
  }
}
