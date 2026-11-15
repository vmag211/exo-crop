// The live field analyser: a full Field for any point on Earth, assembled on the server from keyless public
// services (NASA POWER, Open-Meteo, USDA SSURGO / CSB / CDL, NASA MODIS, US Census, OpenStreetMap) and the
// pure analysis modules next to this file (analysis/, rotation/, planting/).
//
// Where a service has nothing for the place, the field says so ("Not enough data", typical regional values
// marked as such, an assumed crop history marked as such): nothing is invented and nothing is hidden.
//
// Caching: analyzeLivePoint rounds the point to 3 decimals (the precision of liveFieldId) and hands it to a
// private "use cache" function, so a field opened from its id and from the API share one cache entry.
// The result lives a day, or a few minutes when NASA POWER (the source everything else leans on) did not answer,
// so a retry soon can succeed. The frozen demo path never comes through here.
//
// Time is read only inside the "use cache" scope (Cache Components forbids it elsewhere during render).

import { cacheLife } from "next/cache";

import type { FieldScenarios, LoadedField } from "../content";
import { liveFieldId } from "../fieldId";
import { growingMonths, isUsRegion, regionFor, seasonShiftMonths, trendMonths, type Region } from "../regions";
import type { Finding, RiskLevel, Source } from "../types";
import { buildSavedAnswers } from "./answers";
import { buildFindings, monthlyRainClimatology, summarizeClimate, type ClimateSummary, type CoverState } from "./analysis";
import { capitalize } from "./analysis/format";
import { buildPlantingDetailed, fetchForecast } from "./planting";
import {
  ASSUMED,
  REGION_DEFAULTS,
  assumedHistory,
  buildRotationAnalysis,
  coverMonthsForRotation,
  detectRotation,
  plantingWindows,
  type FieldMetrics,
  type HistoryEntry,
} from "./rotation";
import { crop, normalizeCrop, referenceSource } from "./rotation/cropFacts";
import {
  CSB_COVERAGE,
  csbAtPoint,
  fetchCdlHistory,
  fetchNdviMonthly,
  fetchPowerDaily,
  fetchSlope,
  fetchSoil,
  reversePlace,
  type CdlYear,
  type CsbHit,
  type Fetched,
  type Place,
} from "./sources";

export type LiveAnalysis = { field: LoadedField; scenarios: FieldScenarios };

// NASA POWER publishes the latest few days late; ask for data up to this many days ago.
const POWER_LAG_DAYS = 4;
// Earliest Cropland Data Layer year asked for: 2013 to the last full year is about 12 seasons, enough to name a rotation, and
// fewer calls than 2008 on the slowest first-visit path (the history stops after 12 s in fetchCdlHistory).
const CDL_FIRST_YEAR = 2013;
// A crop record needs this many crop-class years before it may name a rotation. The crop-map service is slow and a
// call can lose most of its years; one or two years must not pass for "continuous corn".
const MIN_HISTORY_YEARS = 4;
// NDVI thresholds, the same as the frozen pipeline (pipeline/analysis/findings.py BARE_NDVI = 0.3): below 0.3 is bare soil
// or residue, 0.5 and above is a crop canopy, in between is partial cover.
const NDVI_BARE = 0.3;
const NDVI_CROP = 0.5;
const DAY_MS = 86_400_000;
const NOTE = "Analysed on demand from public NASA and USDA services. Not checked by hand.";

// Where USDA's Cropland Data Layer has pixels (the contiguous United States), as in fetchCdlHistory.
const inCdlCoverage = (lat: number, lon: number) => lat >= 24 && lat <= 50 && lon >= -125.5 && lon <= -66;
const inCsbCoverage = (lat: number, lon: number) =>
  lat >= CSB_COVERAGE.south && lat <= CSB_COVERAGE.north && lon >= CSB_COVERAGE.west && lon <= CSB_COVERAGE.east;

// Plain-language places to find the crop calendar behind a modelled bare-month result (same URLs as rotation/scoring.ts).
// USDA NASS Usual Planting and Harvesting Dates: https://esmis.nal.usda.gov/publication/usual-planting-and-harvesting-dates-us-field-crops
// FAO GIEWS country brief (Honduras crop calendar): https://www.fao.org/giews/countrybrief/country.jsp?code=HND
const NASS_DATES = "https://esmis.nal.usda.gov/publication/usual-planting-and-harvesting-dates-us-field-crops";
const GIEWS_HND = "https://www.fao.org/giews/countrybrief/country.jsp?code=HND";
const GIEWS_CHN = "https://www.fao.org/giews/countrybrief/country.jsp?code=CHN";
const CHINA_REGIONS: readonly Region[] = ["north-china-plain", "northeast-china", "loess-plateau", "yangtze"];

const round3 = (x: number) => Math.round(x * 1000) / 1000 + 0; // "+ 0" turns -0 into 0

/**
 * Analyse one point. Returns null where there is no farmland analysis to give: beyond 66 degrees of latitude
 * (the Arctic and Antarctic circles: no crop calendar in our region table fits and there is almost no cropland,
 * so the page says "not found" rather than invent a calendar) and open water. Cached; see the file comment.
 * Throws only when something unexpected breaks (a bug), never because a service is down.
 */
export async function analyzeLivePoint(lat: number, lon: number): Promise<LiveAnalysis | null> {
  const la = round3(lat);
  const lo = round3(lon);
  if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) return null;
  if (Math.abs(la) > 66) return null;
  return analyzeRounded(la, lo);
}

// ---------------------------------------------------------------------------------------------- helpers

const ymd = (d: Date) =>
  `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

function coordinateText(lat: number, lon: number): string {
  return `${Math.abs(lat).toFixed(3)}° ${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(3)}° ${lon >= 0 ? "E" : "W"}`;
}

/** The crop to call a field after: the first cash or forage crop of its rotation, not a cover or a fallow year. */
function cropWord(sequence: readonly string[], region: Region): string | null {
  for (const name of sequence) {
    if (/fallow/i.test(name)) continue;
    const key = normalizeCrop(name, region);
    if (key && crop(key).kind === "cover") continue;
    return name.replace(/^double-crop /i, "").replace(/^grain /i, "");
  }
  return null;
}

function fieldName(place: Place | null, word: string | null, lat: number, lon: number): string {
  if (!place) return `Field at ${coordinateText(lat, lon)}`;
  const base = word ? `${capitalize(word)} field` : "Field";
  if (place.locality) return `${base} near ${place.locality}`;
  return `${base} in ${place.county ?? place.admin ?? place.country}`;
}

/** The rotation as it reads inside "Going by the usual crop calendar for ...": "corn → soybean (assumed)", "mostly wheat (a mixed record)". */
function rotationPhrase(label: string, assumed: boolean): string {
  const lower = label.toLowerCase();
  if (assumed) return `${lower} (assumed)`;
  const mixed = /^mixed: (mostly .+)$/.exec(lower);
  return mixed ? `${mixed[1]} (a mixed record)` : lower;
}

function coverFromNdvi(ndvi: number[]): CoverState[] {
  return ndvi.map((v) => (v >= NDVI_CROP ? "crop" : v >= NDVI_BARE ? "partial" : "bare"));
}

const bareMonthsOf = (cover: CoverState[]): number[] => cover.flatMap((c, i) => (c === "bare" ? [i + 1] : []));

const sourceIf = <T>(r: Fetched<T> | null): Source | null => (r && r.ok ? r.source : null);

// ---------------------------------------------------------------------------------------------- the analysis

async function analyzeRounded(lat: number, lon: number): Promise<LiveAnalysis | null> {
  "use cache";

  const started = performance.now();
  const times: Record<string, number> = {};
  const timed = <T>(label: string, p: Promise<T>): Promise<T> =>
    p.then((v) => {
      times[label] = Math.round(performance.now() - started);
      return v;
    });

  // b) today in UTC; POWER lags a few days.
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const powerEnd = new Date(today.getTime() - POWER_LAG_DAYS * DAY_MS);
  const lastFullYear = today.getUTCFullYear() - 1;
  const fetchedAt = today.toISOString();
  const id = liveFieldId(lat, lon);
  if (!id) {
    cacheLife("days");
    return null;
  }

  // c) Everything that does not depend on the country starts at once; the place lookup runs beside it.
  const powerP = timed("power", fetchPowerDaily(lat, lon, ymd(powerEnd))); // https://power.larc.nasa.gov/api/temporal/daily/point
  const slopeP = timed("slope", fetchSlope(lat, lon)); // https://api.open-meteo.com/v1/elevation
  const forecastP = timed("forecast", fetchForecast(lat, lon)); // https://api.open-meteo.com/v1/forecast
  const ndviP = timed("ndvi", fetchNdviMonthly(lat, lon, lastFullYear)); // https://modis.ornl.gov/rst/api/v1/MOD13Q1
  const placeRes = await timed("place", reversePlace(lat, lon)); // https://geocoding.geo.census.gov / https://nominatim.openstreetmap.org

  if (!placeRes.ok && placeRes.notLand) {
    cacheLife("days"); // open water or ice does not turn into farmland tomorrow
    return null;
  }
  const place: Place | null = placeRes.ok ? placeRes.place : null;

  // With no place at all (both lookups failed) the country is a guess from the point.
  const region = regionFor(lat, lon, place?.countryCode);
  const us = place ? place.isUS : isUsRegion(region);

  // US only: the soil survey, the field boundary (Minnesota) and the crop-map history (the boundary's own history comes first).
  const soilP = us ? timed("soil", fetchSoil(lat, lon)) : null; // https://sdmdataaccess.sc.egov.usda.gov/Tabular/post.rest
  const csbTried = us && inCsbCoverage(lat, lon);
  const cdlTriedPossible = us && inCdlCoverage(lat, lon);
  const historyP = (async () => {
    let csb: Fetched<CsbHit> | null = null;
    let cdl: Fetched<CdlYear[]> | null = null;
    if (csbTried) csb = await timed("csb", csbAtPoint(lat, lon)); // https://services3.arcgis.com/g6eV2CrSSwCZj8Mc/arcgis/rest/services/NASS_Crop_Sequence_Boundaries_2024/FeatureServer/0/query
    const csbUsable = csb !== null && csb.ok && csb.data.cropHistory.length >= MIN_HISTORY_YEARS;
    if (cdlTriedPossible && !csbUsable) {
      cdl = await timed("cdl", fetchCdlHistory(lat, lon, CDL_FIRST_YEAR, lastFullYear)); // https://nassgeodata.gmu.edu/axis2/services/CDLService/GetCDLValue
    }
    return { csb, cdl };
  })();

  const [power, slope, forecast, ndvi, soil, { csb, cdl }] = await Promise.all([powerP, slopeP, forecastP, ndviP, soilP, historyP]);

  // c) "If slope says open water and there is no place": nothing to analyse.
  const open = !slope.ok && /open water/i.test(slope.reason);
  if (open && !place) {
    cacheLife("days");
    return null;
  }

  // d) region calendar
  const climate = power.ok ? power.data : null;
  const shift = seasonShiftMonths(region, lat, climate ? monthlyRainClimatology(climate) : null);
  const units = us ? "us" : "metric";

  // e) crop history: field boundary, then crop maps, then the region's typical rotation (flagged as assumed).
  const csbYears: HistoryEntry[] = csb && csb.ok ? csb.data.cropHistory : [];
  const cdlYears: HistoryEntry[] =
    cdl && cdl.ok ? cdl.data.flatMap((r) => (r.crop ? [{ year: r.year, crop: r.crop }] : [])) : [];
  const cdlTooShort = cdlYears.length > 0 && cdlYears.length < MIN_HISTORY_YEARS;
  let history: HistoryEntry[] = [];
  let historySource: Source | null = null;
  if (csb && csb.ok && csbYears.length >= MIN_HISTORY_YEARS) {
    history = csbYears;
    historySource = csb.source;
  } else if (cdl && cdl.ok && cdlYears.length >= MIN_HISTORY_YEARS) {
    history = cdlYears;
    historySource = cdl.source;
  }
  let rotation = history.length > 0 ? detectRotation(history) : { label: "", sequence: [] as string[] };
  let cropHistoryAssumed = false;
  let cropHistoryNote: string | undefined;
  if (rotation.sequence.length === 0) {
    const a = assumedHistory(region, lastFullYear - 10, lastFullYear);
    const assumedText = `a typical rotation is assumed: ${a.rotation.label.toLowerCase()}, ${ASSUMED[region].phrase}.`;
    const recordYears = Math.max(csbYears.length, cdlYears.length);
    if (history.length > 0 || (cdl && cdl.ok && recordYears === 0)) {
      cropHistoryNote = `The USDA crop maps show no cropland on this point, so ${assumedText}`;
    } else if (recordYears > 0) {
      const years = recordYears === 1 ? "year" : "years";
      cropHistoryNote = `Only ${recordYears} ${years} of USDA crop-map record came back for this point, too few to name a rotation, so ${assumedText}`;
    } else {
      cropHistoryNote = a.note;
    }
    history = a.history;
    historySource = null;
    rotation = a.rotation;
    cropHistoryAssumed = true;
  }

  // f) cover by month: satellite greenness when MODIS answered, else the usual crop calendar for the rotation.
  let cover: CoverState[];
  let bareMonths: number[];
  let basis: "satellite" | "crop-calendar";
  let calendarSource: Source | null = null;
  if (ndvi.ok) {
    cover = coverFromNdvi(ndvi.data.ndvi);
    bareMonths = bareMonthsOf(cover);
    basis = "satellite";
  } else {
    const modelled = coverMonthsForRotation(rotation.sequence, region, shift);
    cover = modelled.cover;
    bareMonths = modelled.bareMonths;
    basis = "crop-calendar";
    const tropics = region === "choluteca" || region === "dry-corridor" || region === "tropical";
    calendarSource = referenceSource(tropics ? GIEWS_HND : CHINA_REGIONS.includes(region) ? GIEWS_CHN : NASS_DATES);
  }
  const rotationWords = rotationPhrase(rotation.label, cropHistoryAssumed);

  // g) the five findings and the climate summary
  const trend = trendMonths(region, shift);
  const growing = growingMonths(region, shift);
  const findings: Finding[] = buildFindings({
    lat,
    lon,
    units,
    growingMonths: growing,
    seasonWord: trend.word,
    trendMonths: trend.months,
    climate,
    climateSource: power.source,
    slope: slope.ok ? { slopePct: slope.data.slopePct, source: slope.source } : null,
    soil: soil && soil.ok ? { name: soil.data.mapUnit, kFactor: soil.data.kFactor, source: soil.source } : null,
    cover: {
      cover,
      ndvi: ndvi.ok ? ndvi.data.ndvi : null,
      basis,
      rotationWords,
      source: ndvi.ok ? ndvi.source : calendarSource,
    },
  });
  const summary: ClimateSummary | null = climate ? summarizeClimate(climate, growing, trend.months, lat) : null;

  // h) metrics, strategies and the nine climate scenarios
  const erosion = findings.find((f) => f.id === "erosion");
  const erosionLevel: RiskLevel = erosion?.level ?? REGION_DEFAULTS[region].erosion;
  const soilData = soil && soil.ok ? soil.data : null;
  // Regions whose fields are normally irrigated (REGION_DEFAULTS.irrigated): the Central Valley, the North China
  // Plain (winter wheat on groundwater) and lower Yangtze paddy rice.
  const irrigated = REGION_DEFAULTS[region].irrigated;
  const metrics: FieldMetrics = {
    region,
    us,
    shift,
    climate: summary
      ? {
          annualRainMm: summary.annualRainMm,
          growingRainMm: summary.growingRainMm,
          dryShare: summary.dryShare,
          dryChange: summary.dryChange,
          heatDaysPerYear: summary.heatDaysPerYear,
          heavyRainDaysPerYear: summary.heavyRainDaysPerYear,
          rainTrendPctPerDecade: summary.rainTrendPctPerDecade,
          rainTrendDir: summary.rainTrendDir,
          soilWetTrendDir: summary.soilWetTrendDir,
          frostFreeDays: summary.frostFreeDays,
          lastSpringFrost: summary.lastSpringFrost,
          firstFallFrost: summary.firstFallFrost,
          firstFallFrostEarly: summary.firstFallFrostEarly,
        }
      : null,
    bareMonths,
    erosionLevel,
    slopePct: slope.ok ? slope.data.slopePct : null,
    kFactor: soilData?.kFactor ?? null,
    awsMm: soilData?.awsMm ?? null,
    irrigated,
    sources: {
      climate: power.ok ? power.source : null,
      soil: sourceIf(soil),
      slope: sourceIf(slope),
      cover: ndvi.ok ? ndvi.source : null,
      cropHistory: historySource,
    },
  };
  const { strategies, scenarios } = buildRotationAnalysis({ metrics, current: rotation });

  // i) the 14 planting days, starting tomorrow
  const { planting, meta: plantingMeta } = buildPlantingDetailed({
    lat,
    startDate: isoDate(new Date(today.getTime() + DAY_MS)),
    climate,
    capacityMm: soilData?.awsMm ?? null,
    forecast: forecast.ok ? forecast.data : null,
    windows: plantingWindows(region, shift),
    preferredCrop: null,
    us,
  });

  // The services that gave nothing. CDL and MODIS only count when they were tried; the field boundary is not listed
  // because the crop-map history (or the "assumed" flag) already says what happened to the crop record.
  const failed: { key: "power" | "slope" | "forecast" | "soil" | "cdl" | "ndvi"; name: string; source: Source }[] = [];
  if (!power.ok) failed.push({ key: "power", name: "NASA POWER rain and temperature", source: power.source });
  if (!slope.ok) failed.push({ key: "slope", name: "the elevation model", source: slope.source });
  if (!forecast.ok) failed.push({ key: "forecast", name: "the 16-day forecast", source: forecast.source });
  if (soil && !soil.ok) failed.push({ key: "soil", name: "the USDA soil survey", source: soil.source });
  // A crop-map answer that lost most of its years counts as unavailable too (it could not name a rotation).
  if (cdl && (!cdl.ok || cdlTooShort)) failed.push({ key: "cdl", name: "USDA crop maps", source: cdl.source });
  if (!ndvi.ok) failed.push({ key: "ndvi", name: "satellite greenness", source: ndvi.source });
  const sourcesUnavailable = failed.map((f) => f.source.dataset);

  // j) saved answers
  const savedAnswers = buildSavedAnswers({
    strategies,
    planting,
    plantingMeta,
    summary,
    region,
    us,
    irrigated,
    growingMonths: growing,
    cropHistoryAssumed,
    bareMonthsBasis: basis,
    // The climate record, the crop maps and satellite greenness have their own sentences in the answers.
    missing: failed.filter((f) => f.key !== "power" && f.key !== "cdl" && f.key !== "ndvi").map((f) => f.name),
    sources: {
      climate: power.source,
      forecast: sourceIf(forecast),
      soil: sourceIf(soil),
      slope: sourceIf(slope),
      cover: ndvi.ok ? ndvi.source : null,
      cropHistory: historySource,
    },
  });

  // k) the field
  const csbHit = csb && csb.ok ? csb.data : null;
  const noteParts = [NOTE];
  if (csbHit?.distanceM) {
    noteParts.push(
      `The point is ${csbHit.distanceM} m outside the nearest USDA field boundary (a road or farmstead edge), so that boundary is shown.`,
    );
  }
  if (open) noteParts.push("The elevation service reports open water at this point.");

  const field: LoadedField = {
    id,
    name: fieldName(place, cropHistoryAssumed ? null : cropWord(rotation.sequence, region), lat, lon),
    county: place ? place.display : coordinateText(lat, lon),
    lat,
    lon,
    ...(csbHit?.acres != null ? { acres: csbHit.acres } : {}),
    cropHistory: history,
    rotation: { label: rotation.label, sequence: rotation.sequence },
    findings,
    strategies,
    planting,
    savedAnswers,
    _meta: {
      live: true,
      mock: false,
      region,
      ...(place ? { country: place.country, countryCode: place.countryCode } : {}),
      ...(place?.admin ? { admin: place.admin } : {}),
      sourcesUnavailable,
      fetchedAt,
      ...(cropHistoryAssumed ? { cropHistoryAssumed: true } : {}),
      ...(cropHistoryNote ? { cropHistoryNote } : {}),
      bareMonthsBasis: basis,
      seasonShiftMonths: shift,
      units,
      ...(us ? {} : { coarse: true }),
      ...(csbHit
        ? { csbid: csbHit.csbid, outline: { type: "Polygon" as const, coordinates: [csbHit.ring] } }
        : {}),
      note: noteParts.join(" "),
    },
  };

  // m) one log line per analysis
  const total = Math.round(performance.now() - started);
  const detail = Object.entries(times)
    .map(([k, v]) => `${k} ${v}`)
    .join(", ");
  console.log(
    `[live] ${id} ${region} analysed in ${total} ms (finished at ms: ${detail})${sourcesUnavailable.length > 0 ? `; unavailable: ${failed.map((f) => f.name).join(", ")}` : ""}`,
  );

  // l) a day when everything answered; a few minutes when NASA POWER did not, so a retry soon can succeed.
  if (power.ok) cacheLife("days");
  else cacheLife("minutes");

  return { field, scenarios };
}
