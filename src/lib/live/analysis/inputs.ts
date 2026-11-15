// Input and summary types for the live field analysis (the five F2 findings for any point on Earth).
// Pure types: no I/O. The Python reference is pipeline/analysis/findings.py.

import type { Source } from "../../types";

/**
 * Daily NASA POWER series for one point. The four arrays run parallel to `dates` ("YYYY-MM-DD",
 * ascending). A missing day is null (the caller maps POWER's -999 fill value to null).
 */
export type ClimateDaily = {
  dates: string[];
  /** PRECTOTCORR, mm per day. */
  precipMm: (number | null)[];
  /** T2M_MAX, degrees C. */
  tmaxC: (number | null)[];
  /** T2M_MIN, degrees C. */
  tminC: (number | null)[];
  /** GWETROOT, root-zone soil wetness as a 0-1 fraction. */
  rootWetness: (number | null)[];
};

/** How covered one calendar month of the field usually is. */
export type CoverState = "bare" | "partial" | "crop";

export type FindingInputs = {
  lat: number;
  lon: number;
  /** us: inches, °F and 'over 1 inch' in words; metric: mm and °C. */
  units: "us" | "metric";
  /** 1-12, the main crop season for this place (given by the caller). */
  growingMonths: number[];
  /** e.g. "June–August" / "May–October", used as the water-trend metric label. */
  seasonWord: string;
  /** 1-12, the months summed for the water-trend line. */
  trendMonths: number[];
  climate: ClimateDaily | null;
  climateSource: Source;
  slope: { slopePct: number; source: Source } | null;
  soil: { name: string; kFactor: number | null; source: Source } | null;
  cover: {
    cover: CoverState[];
    ndvi: number[] | null;
    basis: "satellite" | "crop-calendar";
    rotationWords: string;
    source: Source | null;
  };
};

export type ClimateSummary = {
  /** Full calendar years used (more than 330 non-null days of rain, Tmax and Tmin). */
  firstYear: number;
  lastYear: number;
  years: number;
  annualRainMm: number;
  growingRainMm: number;
  /** 12 each, long-term means for January..December. */
  monthlyRainMm: number[];
  monthlyTmaxC: number[];
  /** 12, 0-1: share of years with a run of >= 10 days under 1 mm overlapping that month. */
  drySpellShareByMonth: number[];
  /** Mean of drySpellShareByMonth over the growing months. */
  dryShare: number;
  /** Recent mean / early mean of the dry-spell share over the growing months; null when it cannot be formed. */
  dryChange: number | null;
  /** Days a year with Tmax at or above 32 °C. */
  heatDaysPerYear: number;
  /** Days a year with 25 mm or more of rain. */
  heavyRainDaysPerYear: number;
  rainTrendPctPerDecade: number | null;
  rainTrendDir: "up" | "down" | "flat" | null;
  soilWetTrendPctPerDecade: number | null;
  soilWetTrendDir: "up" | "down" | "flat" | null;
  /** Median frost-free days a year; 365 when frost never happens; null when there is too little data. */
  frostFreeDays: number | null;
  /** "MM-DD" medians, null when there is no regular frost season. */
  lastSpringFrost: string | null;
  firstFallFrost: string | null;
  /** 10th percentile (the early end) of the first fall frost, "MM-DD". */
  firstFallFrostEarly: string | null;
};
