// The five F2 findings for any point on Earth, from NASA POWER daily data plus a few static inputs.
// A TypeScript port of the essential logic of pipeline/analysis/findings.py. The chart shapes are the
// FRONTEND ones (data/README.md, "findings[].chart.data shapes", checked by src/components/story/charts/guards.ts),
// not the Python ones. Pure: no I/O, no clock.
//
// Data sources (the caller fetches them; each Source object is passed in):
//   NASA POWER daily point data (PRECTOTCORR, T2M_MAX, T2M_MIN, GWETROOT): https://power.larc.nasa.gov/docs/services/api/temporal/daily/
//   Slope from a 90 m elevation model and the soil erodibility K come from the caller.
//
// Confidence is capped at "medium" wherever a coarse grid decides the answer: POWER rain and temperature
// are model-blended values on a grid of about 50 km, so a single field can differ from them.

import type { Finding, FindingChartKind, FindingId, RiskLevel, Source } from "../../types";
import {
  aboutLength,
  capitalize,
  lengthText,
  monthDayWords,
  monthSpan,
  MONTH_LONG,
  MONTH_SHORT,
  plural,
  tempText,
  trimNumber,
} from "./format";
import type { CoverState, FindingInputs } from "./inputs";
import {
  DEFAULT_K_US,
  DEFAULT_SLOPE_PCT,
  DRY_SPELL_DAYS,
  EROSION_HIGH,
  EROSION_MEDIUM,
  FROST_LOW_DAYS,
  FROST_MEDIUM_DAYS,
  K_US_TO_SI,
  TREND_CLEAR_P,
  USLE_UNIT_LENGTH_M,
  round,
} from "./stats";
import { analyzeClimate } from "./summary";
import type { ClimateAnalysis } from "./summary";

/** A month's dry-spell share must rise or fall by this much (a share of years, 0-1) to be named. */
const CHANGE_POINTS = 0.1;

const MSG_NO_ANSWER = "Not enough data: NASA POWER did not answer for this place, so this check is missing.";
const MSG_SHORT_RECORD =
  "Not enough data: NASA POWER has too few complete years of records for this place, so this check is missing.";

// ---------------------------------------------------------------- helpers

function dedupe(sources: (Source | null | undefined)[]): Source[] {
  const seen = new Set<string>();
  const out: Source[] = [];
  for (const s of sources) {
    if (!s) continue;
    const key = `${s.dataset}|${s.url}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

function finding(
  id: FindingId,
  headline: string,
  level: RiskLevel | undefined,
  confidence: Finding["confidence"],
  glossaryKey: string | undefined,
  kind: FindingChartKind,
  data: unknown,
  sources: (Source | null | undefined)[],
): Finding {
  const f: Finding = { id, headline, confidence, chart: { kind, data }, sources: dedupe(sources) };
  if (level) f.level = level;
  if (glossaryKey) f.glossaryKey = glossaryKey;
  return f;
}

/** A finding the card shows as "Not enough data": no level, low confidence, chart data null. */
function noData(
  id: FindingId,
  kind: FindingChartKind,
  glossaryKey: string | undefined,
  headline: string,
  sources: (Source | null | undefined)[],
): Finding {
  return finding(id, headline, undefined, "low", glossaryKey, kind, null, sources);
}

const isCover = (v: unknown): v is CoverState => v === "bare" || v === "partial" || v === "crop";

// ---------------------------------------------------------------- F2.1 bare months

function bareMonthsFinding(input: FindingInputs, a: ClimateAnalysis | null): Finding {
  const { cover, ndvi, basis, rotationWords, source } = input.cover;
  const sources = [source];
  if (cover.length !== 12 || !cover.every(isCover)) {
    return noData(
      "bare-months",
      "months",
      "ndvi",
      "Not enough data: no month-by-month plant cover came back for this field, so its bare months are unknown.",
      sources,
    );
  }
  const bare = cover.flatMap((c, i) => (c === "bare" ? [i + 1] : []));
  const ndviOut =
    basis === "satellite" && ndvi && ndvi.length === 12 && ndvi.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)
      ? ndvi.map((v) => round(v, 2))
      : null;

  const span = monthSpan(bare);
  let headline: string;
  if (basis === "crop-calendar") {
    const words = rotationWords.trim() || "this rotation";
    const lead = `Going by the usual crop calendar for ${words}, your field`;
    const tail = "(no satellite greenness reading for this field)";
    if (bare.length === 0) headline = `${lead} likely has cover in every month ${tail}.`;
    else if (bare.length === 12) headline = `${lead} is likely bare all year ${tail}.`;
    else headline = `${lead} is likely bare ${span} ${tail}.`;
  } else if (bare.length === 0) {
    headline = "Your field has green cover in every month of a typical year.";
  } else if (bare.length === 12) {
    headline = "Your field shows little green cover all year.";
  } else {
    headline = `Your field is bare ${span}.`;
  }
  // Bare ground in a wetter-than-average month is the part that costs soil.
  if (a && bare.length > 0 && bare.length < 12) {
    const wet = bare.filter((m) => a.summary.monthlyRainMm[m - 1] >= a.summary.annualRainMm / 12);
    if (wet.length > 0) {
      const verb = wet.length === 1 ? "brings" : "bring";
      headline += ` ${capitalize(monthSpan(wet))} ${verb} above-average rain onto bare ground, which can wash soil away.`;
    }
  }

  const level: RiskLevel = bare.length >= 5 ? "high" : bare.length >= 3 ? "medium" : "low";
  const confidence: Finding["confidence"] =
    basis === "crop-calendar" ? "low" : ndviOut !== null ? "high" : "medium";
  return finding(
    "bare-months",
    headline,
    level,
    confidence,
    "ndvi",
    "months",
    { months: MONTH_SHORT, cover, ndvi: ndviOut, bareCount: bare.length },
    sources,
  );
}

// ---------------------------------------------------------------- F2.2 risky seasons

/** The peak month and any neighbour of at least 75% of its value (findings.py "highlight"). */
function peakGroup(values: number[], months: number[]): number[] {
  const top = months.reduce((best, m) => (values[m - 1] > values[best - 1] ? m : best), months[0]);
  const group = [top];
  if (values[top - 1] > 0) {
    for (const nb of [top === 1 ? 12 : top - 1, top === 12 ? 1 : top + 1]) {
      if (months.includes(nb) && values[nb - 1] >= 0.75 * values[top - 1]) group.push(nb);
    }
  }
  return group.sort((x, y) => x - y);
}

function riskySeasonsFinding(input: FindingInputs, a: ClimateAnalysis): Finding {
  const us = input.units === "us";
  const s = a.summary;
  const growing = a.growingMonths;
  const earlyLabel = `${s.firstYear}–${a.split}`;
  const recentLabel = `${a.split + 1}–${s.lastYear}`;
  const pct = (v: number[]): number[] => v.map((x) => Math.round(x * 100));
  const mean100 = (v: number[], months: number[]): number =>
    Math.round((months.reduce((t, m) => t + v[m - 1], 0) / months.length) * 100);

  const delta = (m: number): number => a.dryRecent[m - 1] - a.dryEarly[m - 1];
  const risen = growing.reduce((best, m) => (delta(m) > delta(best) ? m : best), growing[0]);
  const fallen = growing.reduce((best, m) => (delta(m) < delta(best) ? m : best), growing[0]);
  const neighbours = (m: number): number[] => [m === 1 ? 12 : m - 1, m === 12 ? 1 : m + 1];
  const groupOf = (top: number, ok: (m: number) => boolean): number[] =>
    [top, ...neighbours(top).filter((m) => growing.includes(m) && ok(m))].sort((x, y) => x - y);

  const parts: string[] = [];
  if (delta(risen) >= CHANGE_POINTS) {
    const group = groupOf(risen, (m) => delta(m) >= 0.75 * delta(risen));
    parts.push(
      `Dry spells of ${DRY_SPELL_DAYS} or more days in a row now hit ${monthSpan(group)} in about ${mean100(a.dryRecent, group)}% of years (${recentLabel}), up from ${mean100(a.dryEarly, group)}% in ${earlyLabel}.`,
    );
  } else if (delta(fallen) <= -CHANGE_POINTS) {
    const group = groupOf(fallen, (m) => delta(m) <= 0.75 * delta(fallen));
    parts.push(
      `Dry spells of ${DRY_SPELL_DAYS} or more days in a row have become less common in ${monthSpan(group)}: about ${mean100(a.dryRecent, group)}% of years (${recentLabel}), down from ${mean100(a.dryEarly, group)}% in ${earlyLabel}.`,
    );
  } else {
    const peak = growing.reduce((best, m) => (a.dryAll[m - 1] > a.dryAll[best - 1] ? m : best), growing[0]);
    if (a.dryAll[peak - 1] < 0.05) {
      parts.push(`Long dry spells (${DRY_SPELL_DAYS} or more days in a row) are rare in your growing season.`);
    } else {
      parts.push(
        `Dry-spell risk looks steady: spells of ${DRY_SPELL_DAYS} or more days in a row hit ${MONTH_LONG[peak - 1]}, your driest growing month, in about ${Math.round(a.dryAll[peak - 1] * 100)}% of years, with little change between ${earlyLabel} and ${recentLabel}.`,
      );
    }
  }
  if (s.heatDaysPerYear >= 1) {
    parts.push(
      `There ${Math.round(s.heatDaysPerYear) === 1 ? "is" : "are"} about ${plural(Math.round(s.heatDaysPerYear), "day")} a year at ${us ? "90 °F" : "32 °C"} or hotter.`,
    );
  }

  const hf = (() => {
    const g = peakGroup(a.dryAll, growing);
    return g.reduce((t, m) => t + a.dryAll[m - 1], 0) / g.length;
  })();
  const score = Math.max(
    hf >= 0.5 ? 2 : hf >= 0.25 ? 1 : 0,
    s.heatDaysPerYear >= 30 ? 2 : s.heatDaysPerYear >= 10 ? 1 : 0,
  );
  const level: RiskLevel = (["low", "medium", "high"] as const)[score];

  const data = {
    months: MONTH_SHORT,
    unit: "% of years",
    series: [
      { key: "drySpellEarly", label: `Dry spells ${earlyLabel}`, values: pct(a.dryEarly) },
      { key: "drySpellRecent", label: `Dry spells ${recentLabel}`, values: pct(a.dryRecent) },
      { key: "heatWave", label: `Heat waves ${recentLabel}`, values: pct(a.heatWaveRecent) },
    ],
  };
  return finding(
    "risky-seasons",
    parts.join(" "),
    level,
    s.years >= 15 ? "medium" : "low",
    "dry-spell",
    "monthlyBars",
    data,
    [input.climateSource],
  );
}

// ---------------------------------------------------------------- F2.3 water trend

function waterTrendFinding(input: FindingInputs, a: ClimateAnalysis): Finding {
  const us = input.units === "us";
  const s = a.summary;
  const pts = a.seasonRain;
  if (pts.length < 3) {
    return noData(
      "water-trend",
      "line",
      "water-balance",
      "Not enough data: fewer than 3 full seasons of NASA POWER rain are on file for this place, so the water trend is missing.",
      [input.climateSource],
    );
  }
  const word = input.seasonWord.trim();
  const metric = word ? `${word} rainfall` : "Growing-season rainfall";
  const label = word ? `${word} rain` : "growing-season rain";
  const fit = a.rainFit;
  const dir = s.rainTrendDir;
  const since = pts[0].year;
  const meanText = lengthText(a.rainMeanMm, input.units);

  const points = pts.map((p) => ({ year: p.year, value: us ? round(p.value / 25.4, 1) : Math.round(p.value) }));
  const trend =
    fit && dir ? { direction: dir, perDecade: us ? round(fit.slopePerDecade / 25.4, 2) : round(fit.slopePerDecade, 1) } : null;

  let headline: string;
  if (!fit || !dir) {
    headline = `Your field's ${label} averages ${meanText} a season, but only ${plural(pts.length, "full year")} ${pts.length === 1 ? "is" : "are"} on file, too few to show a trend.`;
  } else {
    const amount = aboutLength(Math.abs(fit.slopePerDecade), input.units);
    if (dir === "flat") {
      const move = fit.slopePerDecade < 0 ? "drop" : "rise";
      headline = `Your field's ${label} shows no clear trend since ${since}: the fitted ${move} of ${amount} per decade cannot be told apart from year-to-year swings (average ${meanText} a season).`;
    } else {
      const share = Math.abs(s.rainTrendPctPerDecade ?? 0);
      const hedge = fit.pValue < TREND_CLEAR_P ? "" : " (a possible, not certain, trend)";
      headline = `Your field's ${label} has ${dir === "up" ? "risen" : "dropped"} by ${amount} per decade since ${since} (${Math.round(share)}% of its ${meanText} average)${hedge}.`;
    }
  }
  const wetDir = s.soilWetTrendDir;
  if (wetDir && wetDir !== "flat" && s.soilWetTrendPctPerDecade !== null) {
    headline += ` Root-zone soil wetness (the water in the soil your crop roots reach) has ${wetDir === "up" ? "risen" : "dropped"} about ${Math.round(Math.abs(s.soilWetTrendPctPerDecade))}% per decade in the growing season.`;
  }

  let score = 0;
  if (dir === "down" && fit) score = Math.max(score, fit.pValue < TREND_CLEAR_P ? 2 : 1);
  if (wetDir === "down" && s.soilWetTrendPctPerDecade !== null) {
    // Same rule as findings.py: a clear and sizeable drop is high, any other drop is medium.
    score = Math.max(score, Math.abs(s.soilWetTrendPctPerDecade) >= 5 ? 2 : 1);
  }
  const level: RiskLevel = (["low", "medium", "high"] as const)[score];
  return finding(
    "water-trend",
    headline,
    level,
    pts.length >= 15 ? "medium" : "low",
    "water-balance",
    "line",
    { metric, unit: us ? "in" : "mm", points, trend },
    [input.climateSource],
  );
}

// ---------------------------------------------------------------- F2.4 erosion

/** R factor, MJ mm ha-1 h-1 yr-1, from mean annual rain in mm (Renard and Freimund 1994, J. Hydrology 157). */
export function rainfallErosivity(annualMm: number): number {
  if (annualMm <= 850) return 0.0483 * annualMm ** 1.61;
  return 587.8 - 1.219 * annualMm + 0.004105 * annualMm ** 2;
}

/** USLE slope length-steepness factor (Wischmeier and Smith 1978, Agriculture Handbook 537). */
export function lsFactor(slopePct: number, lengthM: number = USLE_UNIT_LENGTH_M): number {
  const sp = Math.max(slopePct, 0);
  const theta = Math.atan(sp / 100);
  const m = sp < 1 ? 0.2 : sp < 3.5 ? 0.3 : sp < 5 ? 0.4 : 0.5;
  return (lengthM / USLE_UNIT_LENGTH_M) ** m * (65.41 * Math.sin(theta) ** 2 + 4.56 * Math.sin(theta) + 0.065);
}

function erosionFinding(input: FindingInputs, a: ClimateAnalysis, bareCount: number | null): Finding {
  const us = input.units === "us";
  const s = a.summary;
  const slopeReal =
    input.slope && Number.isFinite(input.slope.slopePct) && input.slope.slopePct >= 0 ? input.slope.slopePct : null;
  const kReal =
    input.soil && input.soil.kFactor !== null && Number.isFinite(input.soil.kFactor) && input.soil.kFactor > 0
      ? input.soil.kFactor
      : null;
  const slope = slopeReal ?? DEFAULT_SLOPE_PCT;
  const k = kReal ?? DEFAULT_K_US;
  const defaults: string[] = [];
  if (slopeReal === null) defaults.push("slope");
  if (kReal === null) defaults.push("soil");

  const heavy = s.heavyRainDaysPerYear;
  const modifier =
    a.heavyRecent !== null && heavy > 0 ? Math.max(0.8, Math.min(1.3, a.heavyRecent / heavy)) : 1;
  const index = rainfallErosivity(s.annualRainMm) * (k * K_US_TO_SI) * lsFactor(slope) * modifier;
  const level: RiskLevel = index >= EROSION_HIGH ? "high" : index >= EROSION_MEDIUM ? "medium" : "low";

  const slopeWord = slope < 2 ? "flat" : slope < 5 ? "gentle" : slope < 10 ? "moderate" : "steep";
  const kWord = k < 0.2 ? "resists washing" : k < 0.35 ? "washes moderately easily" : "washes easily";
  const thresh = us ? "1 inch" : "25 mm";
  const slopeText = trimNumber(slope, 1);

  const soilName = input.soil?.name.trim() ?? "";
  const soilValue =
    input.soil === null
      ? "No soil survey here: typical value used"
      : kReal === null
        ? `${soilName || "Soil"}, erodibility not recorded: typical value used`
        : `${soilName || "Soil"}, erodibility K ${k.toFixed(2)}`;
  const heavyN = Math.round(heavy);
  const reasons: { label: string; value: string }[] = [
    {
      label: "Slope",
      value:
        slopeReal === null
          ? `${slopeText}%, a typical value (no elevation reading here)`
          : `${slopeText}% average, from a 90 m elevation model`,
    },
    { label: "Soil", value: soilValue },
    {
      label: "Heavy-rain days",
      value: heavyN >= 1 ? `${heavyN} per year over ${thresh}` : `under 1 per year over ${thresh}`,
    },
  ];
  if (bareCount !== null) reasons.push({ label: "Bare months", value: String(bareCount) });

  const slopePhrase =
    slopeReal === null
      ? `an assumed ${slopeWord} ${slopeText}% slope (no elevation reading here)`
      : `a ${slopeWord} ${slopeText}% slope`;
  const soilPhrase = kReal === null ? "typical soil erodibility (no soil survey here)" : `soil that ${kWord}`;
  let headline = `Erosion risk is ${level}: ${slopePhrase} and ${soilPhrase}.`;
  if (heavyN >= 1) headline += ` About ${heavyN} heavy-rain ${heavyN === 1 ? "day" : "days"} a year (over ${thresh}) can wash soil off.`;
  if (a.heavyEarly !== null && a.heavyRecent !== null && a.heavyEarly >= 1 && a.heavyRecent >= 1.2 * a.heavyEarly) {
    headline += ` Heavy-rain days have become more common since ${a.split}.`;
  }
  if (slopeReal !== null) headline += " Slope is read from a 90 m elevation model.";
  if (defaults.length > 0) headline += ` (Rough estimate: typical values used for ${defaults.join(" and ")}.)`;

  return finding(
    "erosion",
    headline,
    level,
    defaults.length > 0 ? "low" : "medium",
    "erosion-risk",
    "level",
    {
      level,
      reasons,
      // Extra, not drawn: the bare-soil potential behind the level (RUSLE with C = P = 1).
      index: round(index, 1),
      indexUnit: "t/ha/yr (bare-soil potential)",
      defaultsUsed: defaults,
    },
    [input.slope?.source, input.soil?.source, input.climateSource],
  );
}

// ---------------------------------------------------------------- F2.5 frost

function frostFinding(input: FindingInputs, a: ClimateAnalysis): Finding {
  const us = input.units === "us";
  const s = a.summary;
  const f = a.frost;
  if (!f) {
    return noData(
      "frost",
      "dateRange",
      "frost-risk",
      "Not enough data: NASA POWER temperatures for this place are too patchy to estimate frost dates, so this check is missing.",
      [input.climateSource],
    );
  }
  const thr = us ? "32 °F" : "0 °C";
  const base = { thresholdF: 32, ...(f.southern ? { hemisphere: "south" } : {}) };
  const heat = (): string => {
    const hottest = a.hottestMonths.slice(0, 2);
    return `Heat is the risk: ${monthSpan(hottest)} are the hottest months, with daytime highs averaging about ${tempText(s.monthlyTmaxC[a.hottestMonths[0] - 1], input.units)}.`;
  };

  if (f.yearsWithFrost === 0) {
    // The cold side of the record is comfortably above freezing, so a grid-cell error cannot hide a frost.
    const confidence: Finding["confidence"] = f.years >= 15 && f.coldestNightC >= 4 ? "high" : "medium";
    return finding(
      "frost",
      `No frost risk here. ${heat()}`,
      "low",
      confidence,
      "frost-risk",
      "dateRange",
      {
        lastSpringFrost: null,
        firstFallFrost: null,
        frostFreeDays: 365,
        ...base,
        note: `Frost has not occurred at this site in ${plural(f.years, "year")} of NASA POWER data.`,
      },
      [input.climateSource],
    );
  }

  const confidence: Finding["confidence"] = f.years >= 15 ? "medium" : "low";
  if (!f.regular || !f.spring || !f.fall) {
    const rare = f.yearsWithFrost / f.years < 0.2;
    const headline = rare
      ? `Frost is rare here: only ${f.yearsWithFrost} of ${plural(f.years, "year")} had a night at ${thr} or colder, so there are no typical frost dates.`
      : `Frost happens in ${f.yearsWithFrost} of ${plural(f.years, "year")} here, but not on a regular spring and fall pattern, so no typical frost dates are shown.`;
    return finding(
      "frost",
      headline,
      rare ? "low" : "medium",
      confidence,
      "frost-risk",
      "dateRange",
      {
        lastSpringFrost: null,
        firstFallFrost: null,
        frostFreeDays: f.frostFreeDays,
        ...base,
        note: `Frost happened in ${f.yearsWithFrost} of ${plural(f.years, "year")} in NASA POWER data.`,
      },
      [input.climateSource],
    );
  }

  const days = f.frostFreeDays;
  let headline = `Your field is usually frost-free from about ${monthDayWords(f.spring.median)} to ${monthDayWords(f.fall.median)}, roughly ${plural(days, "day")}.`;
  headline += ` In the latest 10% of years the last spring frost comes as late as ${monthDayWords(f.spring.late)}, and in the earliest 10% the first fall frost comes as soon as ${monthDayWords(f.fall.early)}.`;
  const level: RiskLevel = days >= FROST_LOW_DAYS ? "low" : days >= FROST_MEDIUM_DAYS ? "medium" : "high";
  return finding(
    "frost",
    headline,
    level,
    confidence,
    "frost-risk",
    "dateRange",
    {
      lastSpringFrost: { median: f.spring.median, early: f.spring.early, late: f.spring.late },
      firstFallFrost: { median: f.fall.median, early: f.fall.early, late: f.fall.late },
      frostFreeDays: days,
      ...base,
    },
    [input.climateSource],
  );
}

// ---------------------------------------------------------------- entry point

/**
 * The five F2 findings for one field, always in this order: bare-months, risky-seasons, water-trend,
 * erosion, frost. Never throws on missing data: a check without data says "Not enough data".
 */
export function buildFindings(input: FindingInputs): Finding[] {
  const a = input.climate ? analyzeClimate(input.climate, input.growingMonths, input.trendMonths, input.lat) : null;
  const src = [input.climateSource];
  const cover = input.cover.cover;
  const bareCount =
    cover.length === 12 && cover.every(isCover) ? cover.filter((c) => c === "bare").length : null;
  const bare = bareMonthsFinding(input, a);

  if (!a) {
    const why = input.climate === null ? MSG_NO_ANSWER : MSG_SHORT_RECORD;
    return [
      bare,
      noData("risky-seasons", "monthlyBars", "dry-spell", why, src),
      noData("water-trend", "line", "water-balance", why, src),
      noData("erosion", "level", "erosion-risk", why, src),
      noData("frost", "dateRange", "frost-risk", why, src),
    ];
  }
  return [
    bare,
    riskySeasonsFinding(input, a),
    waterTrendFinding(input, a),
    erosionFinding(input, a, bareCount),
    frostFinding(input, a),
  ];
}
