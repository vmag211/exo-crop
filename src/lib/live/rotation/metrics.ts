// The numbers the rotation scores need about one field, and the regional typical values used when a
// number is missing. Pure, no I/O. The live-analysis code builds a FieldMetrics from the services it could
// reach; whatever it could not reach is null, and this file fills it from `REGION_DEFAULTS` and says so,
// so the cards list it under "gaps" instead of passing a guess off as a measurement.

import type { Region } from "../../regions";
import type { RiskLevel, Source } from "../../types";

export type Trend = "up" | "down" | "flat";

export type FieldMetrics = {
  region: Region;
  /** US field: figures read in inches and pounds. */
  us: boolean;
  /** Months the region's calendar is moved later in the year (see seasonShiftMonths). */
  shift: number;
  climate: {
    annualRainMm: number;
    growingRainMm: number;
    /** Typical share (0-1) of growing-season months with a 10+ day dry spell, averaged over the record. */
    dryShare: number;
    /** Dry-spell frequency since 2010 divided by before 2010 (1.5 = half again as often); null if there is no such record. */
    dryChange: number | null;
    /** Days a year at or above 32 °C (90 °F). */
    heatDaysPerYear: number;
    /** Days a year with heavy rain (over 25 mm, 1 inch; HEAVY_RAIN_MM in ../analysis/stats.ts). */
    heavyRainDaysPerYear: number;
    rainTrendPctPerDecade: number | null;
    rainTrendDir: Trend | null;
    soilWetTrendDir: Trend | null;
    frostFreeDays: number | null;
    /** "MM-DD" */
    lastSpringFrost: string | null;
    firstFallFrost: string | null;
    firstFallFrostEarly: string | null;
  } | null;
  /** Months (1-12) the current rotation leaves the soil bare: observed from satellite greenness when `sources.cover` is set, otherwise modelled from the crop calendar. */
  bareMonths: number[];
  erosionLevel: RiskLevel;
  slopePct: number | null;
  /** Soil erodibility (USLE K factor, 0-1). */
  kFactor: number | null;
  /** Plant-available water the soil can store, in mm. */
  awsMm: number | null;
  irrigated: boolean;
  sources: {
    climate: Source | null;
    soil: Source | null;
    slope: Source | null;
    cover: Source | null;
    cropHistory: Source | null;
  };
};

export type RegionDefaults = {
  /** Typical share (0-1) of growing-season months with a 10+ day dry spell. */
  dryShare: number;
  /** Days a year at or above 32 °C. */
  heatDays: number;
  frostFreeDays: number;
  lastSpringFrost: string | null;
  firstFallFrost: string | null;
  firstFallFrostEarly: string | null;
  erosion: RiskLevel;
  annualRainMm: number;
  /** Whether fields here are normally irrigated. */
  irrigated: boolean;
};

// Typical values for a region, used ONLY when the field has no record of its own, and then listed in the
// card's gaps. They are rounded by hand from the climate normals of a representative station and are NOT
// measurements for any field: NOAA 1991-2020 U.S. Climate Normals (https://www.ncei.noaa.gov/products/land-based-station/us-climate-normals)
// for the US regions. Choluteca keeps the values the pipeline already used (pipeline/rotation/scoring.py DEFAULTS); the
// Dry Corridor and the tropics are rounded guesses (rain about 1,400 and 1,500 mm a year, heat all year, no frost).
//   piedmont     Charlotte NC   about 1,090 mm rain, frost-free about 205 days (the pipeline's existing defaults)
//   southeast    Tifton GA      about 1,250 mm, about 90 days at 90 F or hotter, frost-free about 240 days
//   cornbelt     Des Moines IA  about 930 mm, about 20 days at 90 F or hotter, frost-free about 165 days
//   plains       Wichita KS     about 850 mm, about 65 days at 90 F or hotter, frost-free about 190 days
//   delta        Memphis TN     about 1,400 mm, about 85 days at 90 F or hotter, frost-free about 225 days
//   california   Fresno CA      about 280 mm (almost none from June to September), about 105 days at 90 F or hotter
// The Chinese regions are rounded guesses from the climate of a representative city, not station normals:
//   north-china-plain  Shijiazhuang  about 550 mm, mostly July-August; winter wheat is irrigated from groundwater
//   northeast-china    Changchun     about 600 mm, frost-free about 145 days
//   loess-plateau      Changwu       about 580 mm, dryland, erodible loess
//   yangtze            Nanjing       about 1,050 mm, frost-free about 230 days; paddy rice is irrigated
// Dry-spell shares are rough: the point is the order (plains drier than the Corn Belt), not the second digit.
export const REGION_DEFAULTS: Record<Region, RegionDefaults> = {
  piedmont: {
    dryShare: 0.3, heatDays: 30, frostFreeDays: 205, lastSpringFrost: "04-05", firstFallFrost: "10-30",
    firstFallFrostEarly: "10-18", erosion: "medium", annualRainMm: 1100, irrigated: false,
  },
  choluteca: {
    dryShare: 0.45, heatDays: 200, frostFreeDays: 365, lastSpringFrost: null, firstFallFrost: null,
    firstFallFrostEarly: null, erosion: "medium", annualRainMm: 1700, irrigated: false,
  },
  southeast: {
    dryShare: 0.3, heatDays: 90, frostFreeDays: 240, lastSpringFrost: "03-20", firstFallFrost: "11-10",
    firstFallFrostEarly: "10-28", erosion: "medium", annualRainMm: 1250, irrigated: false,
  },
  cornbelt: {
    dryShare: 0.2, heatDays: 20, frostFreeDays: 165, lastSpringFrost: "04-25", firstFallFrost: "10-10",
    firstFallFrostEarly: "09-28", erosion: "medium", annualRainMm: 930, irrigated: false,
  },
  plains: {
    dryShare: 0.4, heatDays: 65, frostFreeDays: 190, lastSpringFrost: "04-15", firstFallFrost: "10-20",
    firstFallFrostEarly: "10-08", erosion: "medium", annualRainMm: 850, irrigated: false,
  },
  delta: {
    dryShare: 0.25, heatDays: 85, frostFreeDays: 225, lastSpringFrost: "03-28", firstFallFrost: "11-05",
    firstFallFrostEarly: "10-22", erosion: "medium", annualRainMm: 1400, irrigated: false,
  },
  california: {
    dryShare: 0.9, heatDays: 105, frostFreeDays: 285, lastSpringFrost: "02-15", firstFallFrost: "11-25",
    firstFallFrostEarly: "11-10", erosion: "medium", annualRainMm: 280, irrigated: true,
  },
  "dry-corridor": {
    dryShare: 0.45, heatDays: 200, frostFreeDays: 365, lastSpringFrost: null, firstFallFrost: null,
    firstFallFrostEarly: null, erosion: "medium", annualRainMm: 1400, irrigated: false,
  },
  "north-china-plain": {
    dryShare: 0.4, heatDays: 45, frostFreeDays: 200, lastSpringFrost: "04-01", firstFallFrost: "10-25",
    firstFallFrostEarly: "10-15", erosion: "low", annualRainMm: 550, irrigated: true,
  },
  "northeast-china": {
    dryShare: 0.25, heatDays: 5, frostFreeDays: 145, lastSpringFrost: "05-05", firstFallFrost: "09-28",
    firstFallFrostEarly: "09-18", erosion: "medium", annualRainMm: 600, irrigated: false,
  },
  "loess-plateau": {
    dryShare: 0.45, heatDays: 10, frostFreeDays: 170, lastSpringFrost: "04-20", firstFallFrost: "10-10",
    firstFallFrostEarly: "09-30", erosion: "high", annualRainMm: 580, irrigated: false,
  },
  yangtze: {
    dryShare: 0.15, heatDays: 40, frostFreeDays: 230, lastSpringFrost: "03-20", firstFallFrost: "11-15",
    firstFallFrostEarly: "11-05", erosion: "low", annualRainMm: 1050, irrigated: true,
  },
  temperate: {
    dryShare: 0.25, heatDays: 25, frostFreeDays: 180, lastSpringFrost: "04-15", firstFallFrost: "10-25",
    firstFallFrostEarly: "10-10", erosion: "medium", annualRainMm: 900, irrigated: false,
  },
  tropical: {
    dryShare: 0.35, heatDays: 200, frostFreeDays: 365, lastSpringFrost: null, firstFallFrost: null,
    firstFallFrostEarly: null, erosion: "medium", annualRainMm: 1500, irrigated: false,
  },
};

/** The metrics with every gap filled from the region's typical values, plus the list of what was filled. */
export type ResolvedMetrics = {
  /** The climate record was read (otherwise every climate number is a regional typical value). */
  hasClimate: boolean;
  region: Region;
  us: boolean;
  shift: number;
  irrigated: boolean;
  dryShare: number;
  dryChange: number | null;
  heatDays: number;
  heavyRainDays: number | null;
  annualRainMm: number;
  growingRainMm: number | null;
  rainTrendPct: number | null;
  rainTrendDir: Trend | null;
  soilWetTrendDir: Trend | null;
  /** Rain or soil moisture trending down. */
  drying: boolean;
  frostFreeDays: number;
  firstFallFrost: string | null;
  firstFallFrostEarly: string | null;
  lastSpringFrost: string | null;
  frostLevel: "low" | "medium" | "high";
  erosionLevel: RiskLevel;
  slopePct: number | null;
  kFactor: number | null;
  awsMm: number | null;
  /** Bare months a year are anchored to a satellite record. */
  observedBare: boolean;
  observedBareMonths: number[];
  /** Plain-language names of what was not measured, in the order the cards should list them. */
  defaults: string[];
  sources: FieldMetrics["sources"];
};

/** Fill the gaps of a FieldMetrics from `REGION_DEFAULTS`. Never throws; every filled value is named in `defaults`. */
export function resolveMetrics(m: FieldMetrics): ResolvedMetrics {
  const d = REGION_DEFAULTS[m.region];
  const defaults: string[] = [];
  const c = m.climate;
  if (!c) {
    defaults.push(
      "rain, heat and frost for this point (no climate record could be read): typical values for the region were used",
    );
  }
  const ffd = c?.frostFreeDays ?? null;
  if (c && ffd === null && d.frostFreeDays < 365) {
    defaults.push("frost dates (no temperature record): typical dates for the region were used");
  }
  const frostFreeDays = ffd ?? d.frostFreeDays;
  const lastSpringFrost = c ? (c.lastSpringFrost ?? (ffd === null ? d.lastSpringFrost : null)) : d.lastSpringFrost;
  const firstFallFrost = c ? (c.firstFallFrost ?? (ffd === null ? d.firstFallFrost : null)) : d.firstFallFrost;
  const firstFallFrostEarly = c
    ? (c.firstFallFrostEarly ?? c.firstFallFrost ?? (ffd === null ? d.firstFallFrostEarly : null))
    : d.firstFallFrostEarly;

  const noTerrain = m.sources.slope === null && m.sources.soil === null && m.slopePct === null && m.kFactor === null;
  if (noTerrain) {
    defaults.push("slope and soil erodibility (no soil or terrain data for this point): the erosion level is a regional assumption");
  }
  if (m.awsMm === null && m.sources.soil === null) {
    defaults.push("how much water the soil can store (no soil survey data for this point)");
  }
  const rainDir = c?.rainTrendDir ?? null;
  const soilDir = c?.soilWetTrendDir ?? null;
  if (c && rainDir === null && soilDir === null) {
    defaults.push("rain and soil-moisture trends (the record was too short or missing)");
  }

  const frostLevel: ResolvedMetrics["frostLevel"] =
    frostFreeDays >= 300 ? "low" : frostFreeDays >= 200 ? "medium" : "high";

  return {
    hasClimate: c !== null,
    region: m.region,
    us: m.us,
    shift: Number.isFinite(m.shift) ? m.shift : 0,
    irrigated: m.irrigated,
    dryShare: clamp01(c ? c.dryShare : d.dryShare),
    dryChange: c?.dryChange ?? null,
    heatDays: Math.max(0, c ? c.heatDaysPerYear : d.heatDays),
    heavyRainDays: c ? c.heavyRainDaysPerYear : null,
    annualRainMm: Math.max(0, c ? c.annualRainMm : d.annualRainMm),
    growingRainMm: c ? Math.max(0, c.growingRainMm) : null,
    rainTrendPct: c?.rainTrendPctPerDecade ?? null,
    rainTrendDir: rainDir,
    soilWetTrendDir: soilDir,
    drying: rainDir === "down" || soilDir === "down",
    frostFreeDays: Math.min(365, frostFreeDays),
    firstFallFrost,
    firstFallFrostEarly,
    lastSpringFrost,
    frostLevel,
    erosionLevel: m.erosionLevel,
    slopePct: m.slopePct,
    kFactor: m.kFactor,
    awsMm: m.awsMm,
    observedBare: m.sources.cover !== null,
    observedBareMonths: m.bareMonths,
    defaults,
    sources: m.sources,
  };
}

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
