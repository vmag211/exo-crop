// Self-check for the live analysis: synthetic climate from a seeded sine model (no Math.random, no clock),
// run through buildFindings, then checked against the frontend chart rules (the same rules as
// src/components/story/charts/guards.ts, repeated here because this file must compile without the "@/" alias).
// runSelfTest() returns the failure messages; an empty array means every check passed.

import type { Source } from "../../types";
import { buildFindings } from "./findings";
import { monthSpan } from "./format";
import type { ClimateDaily, FindingInputs } from "./inputs";
import {
  dayNumber,
  doyToMonthDay,
  findRuns,
  leapNeutralDoy,
  olsTrend,
  quantile,
  tTwoSidedP,
} from "./stats";
import { monthlyRainClimatology, summarizeClimate } from "./summary";

const POWER: Source = {
  dataset: "NASA POWER Daily Agroclimatology",
  provider: "NASA",
  years: "2000–2026",
  resolution: "0.5° × 0.625°",
  url: "https://power.larc.nasa.gov/",
};
const SLOPE_SRC: Source = {
  dataset: "Copernicus GLO-90 elevation",
  provider: "NASA",
  resolution: "90 m",
  url: "https://example.invalid/slope",
};
const SOIL_SRC: Source = {
  dataset: "USDA NRCS SSURGO Soil Survey (Soil Data Access)",
  provider: "USDA",
  url: "https://sdmdataaccess.nrcs.usda.gov/",
};
const CDL_SRC: Source = {
  dataset: "USDA NASS Cropland Data Layer",
  provider: "USDA",
  url: "https://nassgeodata.gmu.edu/CropScape/",
};

// ---------------------------------------------------------------- synthetic climate

/** mulberry32: a small seeded generator, 0 <= x < 1. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Kind = "temperate" | "tropical" | "southern";

/** 2000-01-01 to 2026-11-10, like a real POWER pull on the day this was written. */
function synthClimate(kind: Kind, endYear = 2026, endMonth = 11, endDay = 10, startYear = 2000): ClimateDaily {
  const rand = seeded(kind === "temperate" ? 11 : kind === "tropical" ? 22 : 33);
  const gauss = (): number => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const c: ClimateDaily = { dates: [], precipMm: [], tmaxC: [], tminC: [], rootWetness: [] };
  let i = 0;
  for (let y = startYear; y <= endYear; y += 1) {
    for (let m = 1; m <= 12; m += 1) {
      const dim = [31, y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
      for (let d = 1; d <= dim; d += 1) {
        if (y === endYear && (m > endMonth || (m === endMonth && d > endDay))) return c;
        const doy = leapNeutralDoy(m, d);
        const shifted = kind === "southern" ? doy + 182 : doy;
        let tMean: number;
        let tSpread: number;
        let pWet: number;
        let meanRain: number;
        if (kind === "tropical") {
          tMean = 26 + 3 * Math.sin((2 * Math.PI * (doy - 30)) / 365);
          tSpread = 7;
          pWet = m >= 5 && m <= 10 ? 0.6 : 0.06;
          meanRain = 14;
        } else {
          tMean = 10 + 15 * Math.sin((2 * Math.PI * (shifted - 111)) / 365);
          tSpread = 6;
          pWet = 0.26 + 0.1 * Math.sin((2 * Math.PI * (shifted - 140)) / 365);
          // Recent summers get drier, so dry spells rise in June to August after 2010 (north) or December to February (south).
          const summer = kind === "southern" ? m === 12 || m <= 2 : m >= 6 && m <= 8;
          if (summer && y > 2010) pWet -= 0.1;
          meanRain = 9;
        }
        const wet = rand() < pWet;
        let rain = wet ? -Math.log(1 - rand()) * meanRain : 0;
        if (wet && rand() < 0.05) rain *= 4; // some heavy-rain days
        c.dates.push(`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
        c.precipMm.push(i % 97 === 0 ? null : Math.round(rain * 10) / 10); // a few missing days
        c.tmaxC.push(Math.round((tMean + tSpread + 2.5 * gauss()) * 10) / 10);
        c.tminC.push(Math.round((tMean - tSpread + 2.5 * gauss()) * 10) / 10);
        c.rootWetness.push(Math.round((0.45 + 0.15 * Math.sin((2 * Math.PI * (doy - 100)) / 365) - 0.0015 * (y - 2000) + 0.02 * gauss()) * 1000) / 1000);
        i += 1;
      }
    }
  }
  return c;
}

function baseInput(kind: Kind, climate: ClimateDaily | null): FindingInputs {
  const us = kind === "temperate";
  const tropical = kind === "tropical";
  return {
    lat: kind === "southern" ? -20 : tropical ? 13.3 : 42,
    lon: us ? -93.4 : tropical ? -87.2 : -60,
    units: us ? "us" : "metric",
    growingMonths: tropical ? [5, 6, 7, 8, 9, 10] : kind === "southern" ? [10, 11, 12, 1, 2, 3] : [5, 6, 7, 8, 9],
    seasonWord: tropical ? "May–October" : kind === "southern" ? "October–March" : "June–August",
    trendMonths: tropical ? [5, 6, 7, 8, 9, 10] : kind === "southern" ? [10, 11, 12, 1, 2, 3] : [6, 7, 8],
    climate,
    climateSource: POWER,
    slope: { slopePct: 6, source: SLOPE_SRC },
    soil: { name: "Clarion loam", kFactor: 0.32, source: SOIL_SRC },
    cover: {
      cover: ["bare", "bare", "bare", "bare", "partial", "crop", "crop", "crop", "crop", "partial", "bare", "bare"],
      ndvi: [0.18, 0.24, 0.21, 0.23, 0.43, 0.76, 0.78, 0.78, 0.81, 0.4, 0.25, 0.21],
      basis: "satellite",
      rotationWords: "corn and soybeans",
      source: CDL_SRC,
    },
  };
}

// ---------------------------------------------------------------- the checks

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const twelve = (v: unknown, test: (x: unknown) => boolean): boolean =>
  Array.isArray(v) && v.length === 12 && v.every(test);

function nonFinite(v: unknown, path: string, out: string[]): void {
  if (typeof v === "number" && !Number.isFinite(v)) out.push(path);
  else if (Array.isArray(v)) v.forEach((x, i) => nonFinite(x, `${path}[${i}]`, out));
  else if (isRecord(v)) for (const [k, x] of Object.entries(v)) nonFinite(x, `${path}.${k}`, out);
}

function mdDoy(v: unknown): number | null {
  if (typeof v !== "string") return null;
  const m = /^(\d{2})-(\d{2})$/.exec(v);
  if (!m) return null;
  const mo = Number(m[1]);
  const d = Number(m[2]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return leapNeutralDoy(mo, d);
}

const MONTH_WORDS = "(?:January|February|March|April|May|June|July|August|September|October|November|December)";

/** Numbers left in a headline once years, dates and numbers that carry a unit are removed. */
function bareNumbers(headline: string): string[] {
  let t = headline;
  t = t.replace(/\b(?:19|20)\d\d(?:–(?:19|20)\d\d)?\b/g, " ");
  t = t.replace(new RegExp(`${MONTH_WORDS} \\d{1,2}\\b`, "g"), " ");
  t = t.replace(/\d+ of \d+ years/g, " ");
  t = t.replace(/\d+(?:\.\d+)?\+?\s?(?:or more\s)?(?:full\s)?(?:heavy-rain\s)?(?:%|inch(?:es)?|mm|°\s?[FC]|days?|years?|months?|seasons?|m\b)/g, " ");
  return t.match(/\d+(?:\.\d+)?/g) ?? [];
}

function checkChart(id: string, kind: string, data: unknown, southern: boolean, out: string[]): void {
  const fail = (msg: string): void => {
    out.push(`${id}: ${msg}`);
  };
  if (!isRecord(data)) return fail("chart data is not an object");
  if (kind === "months") {
    if (!twelve(data.months, isText)) fail("months is not 12 labels");
    if (!twelve(data.cover, (v) => v === "bare" || v === "partial" || v === "crop")) fail("cover is not 12 valid states");
    if (!isNum(data.bareCount) || data.bareCount < 0 || data.bareCount > 12) fail("bareCount is not 0 to 12");
    if (data.ndvi !== null && !twelve(data.ndvi, (v) => isNum(v) && v >= 0 && v <= 1)) fail("ndvi is neither null nor 12 numbers in 0..1");
  } else if (kind === "monthlyBars") {
    if (!twelve(data.months, isText)) fail("months is not 12 labels");
    if (!isText(data.unit)) fail("unit is missing");
    const series = data.series;
    if (!Array.isArray(series) || series.length === 0) return fail("no series");
    const keys = series.map((s) => (isRecord(s) ? s.key : null));
    for (const k of ["drySpellEarly", "drySpellRecent", "heatWave"]) if (!keys.includes(k)) fail(`series ${k} is missing`);
    for (const s of series) {
      if (!isRecord(s) || !isText(s.label)) return fail("a series has no label");
      if (!twelve(s.values, (v) => isNum(v) && v >= 0 && v <= 100 && Number.isInteger(v))) fail(`${String(s.key)} is not 12 integers in 0..100`);
    }
  } else if (kind === "line") {
    if (!isText(data.metric) || !isText(data.unit)) fail("metric or unit is missing");
    const pts = data.points;
    if (!Array.isArray(pts) || pts.length < 3) return fail("fewer than 3 points");
    const years = new Set<number>();
    for (const p of pts) {
      if (!isRecord(p) || !isNum(p.year) || !Number.isInteger(p.year) || !isNum(p.value)) return fail("a point has no year or value");
      years.add(p.year);
    }
    if (years.size !== pts.length) fail("two points share a year");
    const t = data.trend;
    if (t !== null && !(isRecord(t) && (t.direction === "up" || t.direction === "down" || t.direction === "flat") && isNum(t.perDecade))) fail("trend is malformed");
  } else if (kind === "level") {
    if (data.level !== "low" && data.level !== "medium" && data.level !== "high") fail("level is not low, medium or high");
    const reasons = data.reasons;
    if (!Array.isArray(reasons) || reasons.length < 3) return fail("fewer than 3 reasons");
    for (const r of reasons) if (!isRecord(r) || !isText(r.label) || !isText(r.value)) fail("a reason has no label or value");
  } else if (kind === "dateRange") {
    const parse = (v: unknown): { m: number; e: number; l: number } | null | "bad" => {
      if (v === null) return null;
      if (!isRecord(v)) return "bad";
      const m = mdDoy(v.median);
      const e = mdDoy(v.early);
      const l = mdDoy(v.late);
      if (m === null || e === null || l === null || e > m || m > l) return "bad";
      return { m, e, l };
    };
    const sp = parse(data.lastSpringFrost);
    const fa = parse(data.firstFallFrost);
    if (sp === "bad" || fa === "bad") return fail("a frost date is not MM-DD or early/median/late are out of order");
    if ((sp === null) !== (fa === null)) fail("only one of the two frost dates is set");
    // South of the equator the last spring frost (Sep/Oct) falls after the first fall frost (Apr/May) on a
    // January-December axis; guards.ts has no wrap-around case, so the check is for the northern calendar only.
    if (sp && fa && !southern && sp.m >= fa.m) fail("last spring frost is not before the first fall frost");
    if (!isNum(data.frostFreeDays) || data.frostFreeDays < 0 || data.frostFreeDays > 366) fail("frostFreeDays is not 0 to 366");
    if (data.thresholdF !== 32) fail("thresholdF is not 32");
    if (sp === null && !isText(data.note)) fail("no frost dates but no note either");
  }
}

function checkFindings(label: string, input: FindingInputs, out: string[]): ReturnType<typeof buildFindings> {
  const fs = buildFindings(input);
  const fail = (msg: string) => out.push(`[${label}] ${msg}`);
  const ids = ["bare-months", "risky-seasons", "water-trend", "erosion", "frost"];
  const kinds = ["months", "monthlyBars", "line", "level", "dateRange"];
  if (fs.length !== 5 || fs.some((f, i) => f.id !== ids[i])) fail(`not the five findings in order: ${fs.map((f) => f.id).join(",")}`);
  const noClimate = input.climate === null;
  fs.forEach((f, i) => {
    const sub: string[] = [];
    if (f.chart.kind !== kinds[i]) fail(`${f.id}: chart kind is ${f.chart.kind}`);
    if (!isText(f.headline)) fail(`${f.id}: empty headline`);
    if (/NaN|undefined|null|Infinity/.test(f.headline)) fail(`${f.id}: headline has a bad token: ${f.headline}`);
    if (f.confidence !== "high" && f.confidence !== "medium" && f.confidence !== "low") fail(`${f.id}: bad confidence`);
    if (f.level !== undefined && f.level !== "low" && f.level !== "medium" && f.level !== "high") fail(`${f.id}: bad level`);
    nonFinite(f, f.id, sub);
    for (const p of sub) fail(`non-finite number at ${p}`);
    if (f.headline.startsWith("Not enough data")) {
      if (f.chart.data !== null) fail(`${f.id}: no-data finding still has chart data`);
      if (f.level !== undefined) fail(`${f.id}: no-data finding has a level`);
      if (f.confidence !== "low") fail(`${f.id}: no-data finding is not low confidence`);
    } else {
      checkChart(f.id, f.chart.kind, f.chart.data, input.lat < 0, out);
      const left = bareNumbers(f.headline);
      if (left.length > 0) fail(`${f.id}: numbers without a unit (${left.join(", ")}) in: ${f.headline}`);
    }
    if (f.sources.length === 0 && f.id !== "bare-months") fail(`${f.id}: no sources`);
    if (f.id !== "bare-months" && noClimate && !f.headline.startsWith("Not enough data")) fail(`${f.id}: not flagged as missing without climate`);
  });
  if (noClimate) {
    for (const f of fs.slice(1)) {
      if (f.headline !== "Not enough data: NASA POWER did not answer for this place, so this check is missing.") fail(`${f.id}: wrong no-climate headline`);
    }
  }
  return fs;
}

export function runSelfTest(): string[] {
  const out: string[] = [];
  const fail = (msg: string) => out.push(msg);

  // --- helper unit checks
  const fit = olsTrend([1, 2, 3, 4, 5], [2, 4, 6, 8, 10]);
  if (!fit || Math.abs(fit.slope - 2) > 1e-12 || fit.pValue !== 0) fail("olsTrend on a perfect line is wrong");
  if (Math.abs(tTwoSidedP(2, 10) - 0.07339) > 1e-4) fail(`tTwoSidedP(2, 10) = ${tTwoSidedP(2, 10)}, expected about 0.07339`);
  if (Math.abs(tTwoSidedP(2.228, 10) - 0.05) > 1e-3) fail("tTwoSidedP(2.228, 10) is not about 0.05");
  if (dayNumber(1970, 1, 1) !== 0 || dayNumber(2000, 3, 1) !== 11017) fail("dayNumber is wrong");
  if (monthSpan([12, 1, 2, 3, 4]) !== "December to April") fail(`monthSpan wrap: ${monthSpan([12, 1, 2, 3, 4])}`);
  if (monthSpan([6, 7]) !== "June and July" || monthSpan([7]) !== "July") fail("monthSpan short runs are wrong");
  if (doyToMonthDay(leapNeutralDoy(2, 29)) !== "02-28" || doyToMonthDay(leapNeutralDoy(10, 6)) !== "10-06") fail("doy round trip is wrong");
  if (quantile([1, 2, 3, 4, 5], 0.5) !== 3 || quantile([], 0.5) !== null) fail("quantile is wrong");
  const runs = findRuns([0, 0, null, 0, 0, 0, 5, 0], [1, 2, 3, 4, 5, 6, 7, 8], (v) => v < 1, 3);
  if (runs.length !== 1 || runs[0][0] !== 3 || runs[0][1] !== 5) fail(`findRuns split on a missing day is wrong: ${JSON.stringify(runs)}`);
  if (findRuns([0, 0, 0, 0], [1, 2, 4, 5], (v) => v < 1, 3).length !== 0) fail("findRuns joined across a gap in the dates");

  // --- temperate, US units
  const temperate = synthClimate("temperate");
  const iowaLike = checkFindings("temperate", baseInput("temperate", temperate), out);
  const summary = summarizeClimate(temperate, [5, 6, 7, 8, 9], [6, 7, 8], 42);
  if (!summary) fail("summarizeClimate returned null for 26 years");
  else {
    if (summary.years !== 26 || summary.firstYear !== 2000 || summary.lastYear !== 2025) fail(`full years are ${summary.firstYear}-${summary.lastYear} (${summary.years}), expected 2000-2025: 2026 is partial`);
    if (summary.monthlyRainMm.length !== 12 || summary.monthlyTmaxC.length !== 12 || summary.drySpellShareByMonth.length !== 12) fail("summary arrays are not 12 long");
    if (!summary.lastSpringFrost || !summary.firstFallFrost) fail("temperate summary has no frost dates");
    else {
      const sp = mdDoy(summary.lastSpringFrost) ?? 0;
      const fa = mdDoy(summary.firstFallFrost) ?? 0;
      if (sp < mdDoy("03-25")! || sp > mdDoy("05-15")!) fail(`last spring frost ${summary.lastSpringFrost} is outside 03-25..05-15`);
      if (fa < mdDoy("09-20")! || fa > mdDoy("11-10")!) fail(`first fall frost ${summary.firstFallFrost} is outside 09-20..11-10`);
    }
    if (summary.heatDaysPerYear < 1) fail("no heat days in the temperate summary");
    if (summary.dryChange === null || summary.dryChange <= 1) fail(`dryChange is ${String(summary.dryChange)}; the synthetic summers dry out after 2010, expected above 1`);
  }
  const rain = monthlyRainClimatology(temperate);
  if (rain.length !== 12 || rain.some((v) => !isNum(v) || v < 0)) fail("monthlyRainClimatology is not 12 non-negative numbers");
  if (!/inch|°F/.test(iowaLike[2].headline + iowaLike[4].headline + iowaLike[3].headline)) fail("US findings use no inches or °F");
  if (!/over 1 inch/.test(JSON.stringify(iowaLike[3].chart.data))) fail("US erosion reason does not say 'over 1 inch'");
  const lineUnit = (iowaLike[2].chart.data as { unit?: string } | null)?.unit;
  if (lineUnit !== "in") fail(`US water-trend unit is ${String(lineUnit)}, expected in`);
  if (iowaLike[4].headline.includes("No frost")) fail("temperate frost finding says there is no frost");
  if (!iowaLike[3].sources.includes(SLOPE_SRC) || !iowaLike[3].sources.includes(SOIL_SRC) || !iowaLike[3].sources.includes(POWER)) fail("erosion sources are not slope, soil and climate");
  if (iowaLike[0].sources.length !== 1 || iowaLike[0].sources[0] !== CDL_SRC) fail("bare-months sources are not the cover source");

  // --- frost-free tropical, metric
  const tropical = synthClimate("tropical");
  const trop = checkFindings("tropical", baseInput("tropical", tropical), out);
  const fd = trop[4].chart.data as { lastSpringFrost: unknown; firstFallFrost: unknown; frostFreeDays: number; note?: string };
  if (fd.lastSpringFrost !== null || fd.firstFallFrost !== null || fd.frostFreeDays !== 365) fail("tropical frost is not null/null/365");
  if (!trop[4].headline.includes("Heat")) fail(`tropical frost headline is not about heat: ${trop[4].headline}`);
  if (!/Frost has not occurred at this site in \d+ years of NASA POWER data\./.test(fd.note ?? "")) fail("tropical frost note is wrong");
  if (!/ mm/.test(trop[2].headline) || (trop[2].chart.data as { unit?: string }).unit !== "mm") fail("metric water-trend does not use mm");
  if (!/°C/.test(trop[4].headline)) fail("metric heat headline does not use °C");

  // --- rare frost (3 years with one frosty night) and an irregular pattern (a January frost every year)
  const withFrostOn = (c: ClimateDaily, dates: string[]): ClimateDaily => ({
    ...c,
    tminC: c.tminC.map((v, i) => (dates.includes(c.dates[i]) ? -1.5 : v)),
  });
  const rare = checkFindings("rare-frost", baseInput("tropical", withFrostOn(tropical, ["2005-01-15", "2011-01-20", "2018-02-02"])), out);
  const rd = rare[4].chart.data as { lastSpringFrost: unknown; firstFallFrost: unknown; frostFreeDays: number; note?: string };
  if (!rare[4].headline.startsWith("Frost is rare here: only 3 of 26 years")) fail(`rare frost headline: ${rare[4].headline}`);
  if (rd.lastSpringFrost !== null || rd.firstFallFrost !== null || rd.frostFreeDays !== 365 || !rd.note) fail("rare frost data is not null/null/365 with a note");
  const januaries: string[] = [];
  for (let y = 2000; y <= 2025; y += 1) januaries.push(`${y}-01-10`);
  const irregular = checkFindings("irregular-frost", baseInput("tropical", withFrostOn(tropical, januaries)), out);
  if (!irregular[4].headline.startsWith("Frost happens in 26 of 26 years here, but not on a regular")) fail(`irregular frost headline: ${irregular[4].headline}`);
  if (irregular[4].level !== "medium") fail("irregular frost is not medium");

  // --- southern hemisphere (July-to-June frost year)
  const south = synthClimate("southern");
  const sh = checkFindings("southern", { ...baseInput("southern", south), units: "metric" }, out);
  const sd = sh[4].chart.data as { lastSpringFrost: { median: string } | null; firstFallFrost: { median: string } | null; hemisphere?: string };
  if (!sd.lastSpringFrost || !sd.firstFallFrost) fail("southern frost has no dates");
  else {
    const sp = mdDoy(sd.lastSpringFrost.median) ?? 0;
    const fa = mdDoy(sd.firstFallFrost.median) ?? 0;
    if (sp < mdDoy("08-20")! || sp > mdDoy("11-25")!) fail(`southern last spring frost ${sd.lastSpringFrost.median} is outside 08-20..11-25`);
    if (fa < mdDoy("03-15")! || fa > mdDoy("06-15")!) fail(`southern first fall frost ${sd.firstFallFrost.median} is outside 03-15..06-15`);
    if (sd.hemisphere !== "south") fail("southern frost data is not marked hemisphere: south");
  }

  // --- crop-calendar basis
  const cal = baseInput("temperate", temperate);
  cal.cover = { ...cal.cover, basis: "crop-calendar", ndvi: null, source: null };
  const calF = checkFindings("crop-calendar", cal, out);
  if (!calF[0].headline.startsWith("Going by the usual crop calendar for corn and soybeans, your field is likely bare November to April")) fail(`crop-calendar headline: ${calF[0].headline}`);
  if (!calF[0].headline.includes("(no satellite greenness reading for this field)")) fail("crop-calendar headline does not say there is no satellite reading");
  if (calF[0].confidence !== "low") fail("crop-calendar bare-months is not low confidence");
  if ((calF[0].chart.data as { ndvi: unknown }).ndvi !== null) fail("crop-calendar ndvi is not null");
  if (calF[0].sources.length !== 0) fail("crop-calendar finding lists a source it did not use");

  // --- defaults for slope and soil
  const noStatic = baseInput("temperate", temperate);
  noStatic.slope = null;
  noStatic.soil = null;
  const ns = checkFindings("no-slope-no-soil", noStatic, out);
  if (ns[3].confidence !== "low") fail("erosion with defaults is not low confidence");
  if (!JSON.stringify(ns[3].chart.data).includes("No soil survey here: typical value used")) fail("erosion does not say no soil survey");
  if (ns[3].sources.some((s) => s === SLOPE_SRC || s === SOIL_SRC)) fail("erosion lists slope or soil sources that were not used");

  // --- missing climate
  checkFindings("no-climate", baseInput("temperate", null), out);
  const short = synthClimate("temperate", 2003, 6, 1);
  const shortF = checkFindings("short-record", baseInput("temperate", short), out);
  if (shortF.slice(1).some((f) => !f.headline.startsWith("Not enough data"))) fail("a 3-year record still produced climate findings");
  if (summarizeClimate(short, [5, 6], [6, 7], 42) !== null) fail("summarizeClimate did not return null for under 5 full years");

  // --- no cover record at all
  const badCover = baseInput("temperate", temperate);
  badCover.cover = { ...badCover.cover, cover: [] };
  const bc = buildFindings(badCover);
  if (!bc[0].headline.startsWith("Not enough data") || bc[0].chart.data !== null) fail("empty cover is not reported as not enough data");

  return out;
}
