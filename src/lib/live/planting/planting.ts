// The planting calendar (F5) for any point on Earth: 14 days from a start date, each with a
// dry-spell risk, a level and plain reasons. Ported from pipeline/model/planting.py; the trained
// model is left out, so the history part is the look-alike-seasons baseline (baseline.ts) and the
// forecast part is blended in the same way as the Python reference. Pure: every date comes from the
// input, nothing reads the clock, nothing is random.
//
// How a day's risk is made (every constant is a tunable default from planting.py):
//   1. History: the share of past years in which sowing near this date met a 10-day dry spell.
//   2. Forecast: the forecast covers part of the 30-day window after sowing. A complete 10-day dry
//      run in it gives FC_DRY_SPELL_P; a dry run still going when the forecast ends raises the
//      risk in proportion to its length; otherwise only the unseen part of the window keeps the
//      history risk (history * unseen days / 30).
//   3. Blend: risk = (1 - a) * history + a * forecast, with a = 0.6 when 10 or more forecast days
//      follow the sowing day, fading to 0.2 as fewer do (rain skill drops with lead time).
//      This blend is a heuristic, not trained.
//   4. Dry seedbed: if the soil-water bucket is under the planting line the seed may not sprout
//      before a dry spell, so the risk is at least DRY_SEEDBED_FLOOR.
// Levels: low under 0.20, medium from 0.20, high from 0.35 (the base rate of false starts in the
// Charlotte and Choluteca fields is roughly 0.1 to 0.3).

import type { Planting, PlantingDay, RiskLevel } from "../../types";
import { AnalogBaseline, buildSamples, DRY_DAY_MM, DRY_SPELL_DAYS, HORIZON_DAYS, type BaselineResult } from "./baseline";
import { DEFAULT_CAPACITY_MM, planBucket, STALE_DAYS, type StartSource } from "./bucket";
import { dayOfYear, dayToIso, daysFromCivil, daysInMonth, isoToDay, monthDayLabel, yearOf } from "./calendar";
import type { ForecastDaily } from "./forecast";
import { indexForecast, toSeries, type ClimateInput } from "./series";
import { depth, percent, plural, temperature } from "./text";

export const DAYS = 14;
export const LEVEL_MEDIUM = 0.2;
export const LEVEL_HIGH = 0.35;
export const FORECAST_WEIGHT = 0.6;
export const FORECAST_WEIGHT_MIN = 0.2;
export const FC_DRY_SPELL_P = 0.85;
export const DRY_SEEDBED_FLOOR = 0.25;
export const HOT_TMAX_C = 33;
/** Dry-spell rate assumed for the part of the 30-day window the forecast does not reach, when there is no record at all. */
export const UNSEEN_PRIOR = 0.2;
/** Risk shown for a day that cannot be rated. */
const UNRATED_RISK = 0.5;

export type ClimateDaily = ClimateInput;

export type PlantingWindow = { crop: string; plantFrom: string; plantBy: string };

export type PlantingInput = {
  lat: number;
  /** 'YYYY-MM-DD': the first of the 14 days. */
  startDate: string;
  climate: ClimateDaily | null;
  /** SSURGO available water in mm; null when there is no soil survey for the place. */
  capacityMm: number | null;
  forecast: ForecastDaily | null;
  /**
   * Usual planting windows. plantFrom and plantBy are either 'YYYY-MM-DD' or a yearly 'MM-DD'
   * (a window with plantBy before plantFrom runs over the new year).
   */
  windows: PlantingWindow[];
  preferredCrop?: string | null;
  /** Say inches and degrees Fahrenheit in the words. */
  us: boolean;
};

export type PlantingMeta = {
  /** What rated the days: look-alike seasons (with the forecast if there was one), the forecast alone, or nothing. */
  engine: "look-alike" | "forecast-only" | "none";
  forecastUsed: boolean;
  soilWater: StartSource;
  capacityDefaulted: boolean;
  /** Days rated from fewer than 3 similar past years. */
  lowConfidenceDays: number;
  /** Calendar years of past rain the look-alike seasons were drawn from. */
  recordYears: number;
  crop: string;
  /** True when the crop's usual planting window overlaps the 14 days. False means no window is open (see windowNote). */
  inWindow: boolean;
  /**
   * When usual planting windows exist and none is open in the 14 days: the plain sentence saying so (it is also
   * the first sentence of the planting note). Null when a window is open or there are no readable windows.
   */
  windowNote: string | null;
};

export function levelFor(risk: number): RiskLevel {
  return risk >= LEVEL_HIGH ? "high" : risk >= LEVEL_MEDIUM ? "medium" : "low";
}

const round2 = (x: number) => Math.round(x * 100) / 100;

// ---------------------------------------------------------------- crop choice

type Interval = { from: number; by: number };

/** Day-number intervals for a window in the years around the start date. */
function intervalsFor(w: PlantingWindow, start: number): Interval[] {
  const fromIso = isoToDay(w.plantFrom);
  const byIso = isoToDay(w.plantBy);
  if (fromIso !== null && byIso !== null && /^\d{4}-/.test(w.plantFrom) && /^\d{4}-/.test(w.plantBy)) {
    return byIso >= fromIso ? [{ from: fromIso, by: byIso }] : [];
  }
  const a = /^(\d{1,2})-(\d{1,2})$/.exec(w.plantFrom.trim());
  const b = /^(\d{1,2})-(\d{1,2})$/.exec(w.plantBy.trim());
  if (!a || !b) return [];
  const [fm, fd, bm, bd] = [Number(a[1]), Number(a[2]), Number(b[1]), Number(b[2])];
  if (fm < 1 || fm > 12 || bm < 1 || bm > 12 || fd < 1 || bd < 1) return [];
  const wraps = bm < fm || (bm === fm && bd < fd);
  const startYear = yearOf(start);
  const out: Interval[] = [];
  for (let y = startYear - 1; y <= startYear + 1; y++) {
    const from = daysFromCivil(y, fm, Math.min(fd, daysInMonth(y, fm)));
    const byYear = wraps ? y + 1 : y;
    out.push({ from, by: daysFromCivil(byYear, bm, Math.min(bd, daysInMonth(byYear, bm))) });
  }
  return out;
}

/** What chooseCrop answers: the crop, whether its window is open, and (when it is not) the day number it next opens. */
export type CropChoice = { crop: string; inWindow: boolean; opensOn: number | null };

/** The sentence for "no window is open": it never lets a closed window pass for the season. */
export function noWindowSentence(crop: string, opensOn: number | null): string {
  const opens = opensOn === null ? "" : `; it usually opens around ${monthDayLabel(opensOn)}`;
  return `No planting window for ${crop} is open in these ${DAYS} days${opens}. The days are rated for rain risk only.`;
}

/**
 * The crop to rate the 14 days for. Only crops whose window overlaps the 14 days are chosen while one
 * exists: the preferred crop if its window overlaps them, else the crop whose window overlaps them most
 * (ties go to the earlier one in the list). When none overlaps, the crop whose window opens soonest after
 * the start date is kept as the crop, with inWindow false and opensOn the day number it opens (null when
 * no window opens later). With no windows at all the preferred crop is kept (or the word "crop"),
 * inWindow is false and opensOn is null.
 */
export function chooseCrop(windows: PlantingWindow[], startDate: string, preferredCrop?: string | null): CropChoice {
  const start = isoToDay(startDate);
  const preferred = preferredCrop?.trim() || null;
  if (start === null || windows.length === 0) return { crop: preferred ?? "crop", inWindow: false, opensOn: null };
  const last = start + DAYS - 1;
  const rows = windows.flatMap((w) => {
    const intervals = intervalsFor(w, start);
    if (intervals.length === 0) return []; // dates we cannot read say nothing about the season
    let overlap = 0;
    let opensOn = Number.POSITIVE_INFINITY;
    for (const { from, by } of intervals) {
      overlap = Math.max(overlap, Math.max(0, Math.min(by, last) - Math.max(from, start) + 1));
      if (from > last) opensOn = Math.min(opensOn, from);
    }
    return [{ crop: w.crop, overlap, opensOn }];
  });
  if (rows.length === 0) return { crop: preferred ?? windows[0].crop, inWindow: false, opensOn: null };
  // Only crops that can be sown in these 14 days are candidates while there is one.
  const open = rows.filter((r) => r.overlap > 0);
  if (open.length > 0) {
    const wanted = preferred?.toLowerCase();
    const pick = wanted ? open.find((r) => r.crop.trim().toLowerCase() === wanted) : undefined;
    if (pick) return { crop: pick.crop, inWindow: true, opensOn: null };
    let best = open[0];
    for (const r of open) if (r.overlap > best.overlap) best = r;
    return { crop: best.crop, inWindow: true, opensOn: null };
  }
  let next = rows[0];
  for (const r of rows) if (r.opensOn < next.opensOn) next = r;
  return { crop: next.crop, inWindow: false, opensOn: Number.isFinite(next.opensOn) ? next.opensOn : null };
}

// ---------------------------------------------------------------- forecast part

type ForecastNote =
  | { kind: "dry-run"; startsInDays: number }
  | { kind: "dry-tail"; days: number }
  | { kind: "wet"; mm: number }
  | { kind: "light"; mm: number }
  | { kind: "some"; mm: number; days: number };

type ForecastPart = { risk: number; seen: number; note: ForecastNote };

/**
 * What the forecast says about the days after sowing. `after` is the forecast rain for the days
 * after the sowing day (day 1 first); the part before the first gap is what the forecast covers.
 */
function forecastPart(after: (number | null)[], hist: number): ForecastPart | null {
  const seen: number[] = [];
  for (const v of after) {
    if (v === null) break;
    seen.push(v);
  }
  if (seen.length === 0) return null;
  let run = 0;
  for (let j = 0; j < seen.length; j++) {
    run = seen[j] < DRY_DAY_MM ? run + 1 : 0;
    if (run >= DRY_SPELL_DAYS && j - run + 1 < HORIZON_DAYS) {
      return { risk: FC_DRY_SPELL_P, seen: seen.length, note: { kind: "dry-run", startsInDays: j - run + 2 } };
    }
  }
  const unseen = Math.max(0, HORIZON_DAYS - seen.length);
  const clear = (hist * unseen) / HORIZON_DAYS;
  if (run >= 3) {
    const boost = ((FC_DRY_SPELL_P - clear) * Math.min(run, DRY_SPELL_DAYS)) / DRY_SPELL_DAYS * 0.7;
    return { risk: clear + Math.max(0, boost), seen: seen.length, note: { kind: "dry-tail", days: run } };
  }
  const days = Math.min(7, seen.length);
  const mm = seen.slice(0, days).reduce((a, b) => a + b, 0);
  const note: ForecastNote =
    days === 7 && mm >= 10 ? { kind: "wet", mm } : days === 7 && mm < 5 ? { kind: "light", mm } : { kind: "some", mm, days };
  return { risk: clear, seen: seen.length, note };
}

function forecastReason(note: ForecastNote, us: boolean): string {
  const thr = depth(DRY_DAY_MM, us);
  const rain = (mm: number) => (mm < 0.05 ? null : depth(mm, us));
  switch (note.kind) {
    case "dry-run":
      return `The forecast shows ${DRY_SPELL_DAYS} dry days in a row (under ${thr} a day) starting ${
        note.startsInDays === 1 ? "the day after this date" : `${note.startsInDays} days after this date`
      }.`;
    case "dry-tail":
      return `The forecast ends with ${note.days} dry days in a row (under ${thr} a day), and the dry spell may carry on.`;
    case "wet":
      return `About ${rain(note.mm)} of rain is forecast over the week after this date.`;
    case "light":
      return rain(note.mm) === null
        ? "No rain is forecast over the week after this date."
        : `Only about ${rain(note.mm)} of rain is forecast over the week after this date.`;
    case "some": {
      const span =
        note.days === 1 ? "on the day after this date" : note.days === 7 ? "over the week after this date" : `over the ${note.days} days after this date`;
      return rain(note.mm) === null ? `No rain is forecast ${span}.` : `About ${rain(note.mm)} of rain is forecast ${span}.`;
    }
  }
}

function historyReason(b: BaselineResult, overallRate: number): string {
  if (b.nYears === 0) {
    return `No similar past seasons on record near this date, so this uses the place's long-run average of ${percent(overallRate)}.`;
  }
  const k = Math.round(b.falseYears);
  const years = `${b.nYears} past ${plural(b.nYears, "year", "years")}`;
  const text = b.usedTriggers
    ? `In ${k} of ${years} with a wet start near this date, a ${DRY_SPELL_DAYS}-day dry spell began within a month of sowing.`
    : `In ${k} of ${years}, a sowing near this date would have met a ${DRY_SPELL_DAYS}-day dry spell within a month (no wet start to go by).`;
  return b.lowConfidence ? `${text} Only ${b.nYears} to go on, so treat this as rough.` : text;
}

// ---------------------------------------------------------------- build

export function buildPlantingDetailed(input: PlantingInput): { planting: Planting; meta: PlantingMeta } {
  const start = isoToDay(input.startDate);
  if (start === null) throw new RangeError(`startDate must be a real date written YYYY-MM-DD, got "${input.startDate}"`);
  const { us } = input;

  const capacityDefaulted = !(typeof input.capacityMm === "number" && Number.isFinite(input.capacityMm) && input.capacityMm > 0);
  const capacityMm = capacityDefaulted ? DEFAULT_CAPACITY_MM : (input.capacityMm as number);

  const series = toSeries(input.climate);
  const samples = series ? buildSamples(series) : [];
  const baseline = samples.length > 0 ? new AnalogBaseline(samples) : null;
  const lookup = indexForecast(input.forecast);
  const plan = planBucket({ lat: input.lat, capacityMm, start, nDays: DAYS, series, forecast: lookup });

  let forecastMm = 0;
  for (let k = 0; k < DAYS; k++) forecastMm += lookup(start + k)?.rain ?? 0;
  const engine: PlantingMeta["engine"] = baseline ? "look-alike" : input.forecast ? "forecast-only" : "none";

  const rated: boolean[] = [];
  const days: PlantingDay[] = [];
  let lowConfidenceDays = 0;
  let forecastDays = 0;
  for (let k = 0; k < DAYS; k++) {
    const day = start + k;
    const iso = dayToIso(day);
    const b = baseline ? baseline.predict(dayOfYear(day)) : null;
    const after: (number | null)[] = [];
    for (let j = 1; j < HORIZON_DAYS + DRY_SPELL_DAYS; j++) after.push(lookup(day + j)?.rain ?? null);
    const part = input.forecast ? forecastPart(after, b ? b.risk : UNSEEN_PRIOR) : null;

    if (!b && !part) {
      rated.push(false);
      days.push({ date: iso, risk: UNRATED_RISK, level: "medium", reasons: ["Not enough data to rate this day."] });
      continue;
    }
    rated.push(true);
    const hist = b ? b.risk : UNSEEN_PRIOR;
    let risk = hist;
    if (part) {
      forecastDays += 1;
      const a = FORECAST_WEIGHT_MIN + ((FORECAST_WEIGHT - FORECAST_WEIGHT_MIN) * Math.min(part.seen, 10)) / 10;
      risk = (1 - a) * hist + a * part.risk;
    }
    if (b?.lowConfidence) lowConfidenceDays += 1;

    const share = plan.shares[k];
    let soilReason: string | null = null;
    if (share !== null) {
      if (share < plan.plantLineShare) {
        risk = Math.max(risk, DRY_SEEDBED_FLOOR);
        soilReason = "Soil is drier than the planting line.";
      } else {
        soilReason = "Soil is moist enough to sow.";
      }
    }
    const tmax = lookup(day)?.tmax ?? null;
    const hotReason = tmax !== null && tmax >= HOT_TMAX_C ? `Hot days (up to ${temperature(tmax, us)}) will dry the seedbed quickly.` : null;
    const fcReason = part ? forecastReason(part.note, us) : null;
    const histReason = b
      ? historyReason(b, baseline ? baseline.overallRate : 0)
      : "There is not enough past rainfall record here, so this rating rests on the forecast alone.";
    const forecastLeads = part !== null && (part.note.kind === "dry-run" || part.note.kind === "dry-tail");
    const ordered = forecastLeads ? [fcReason, histReason, soilReason, hotReason] : [histReason, fcReason, soilReason, hotReason];
    const reasons = ordered.filter((r): r is string => r !== null).slice(0, 3);

    const final = round2(Math.min(Math.max(risk, 0), 1));
    days.push({ date: iso, risk: final, level: levelFor(final), reasons });
  }

  let bestIndex = 0;
  let bestRisk = Number.POSITIVE_INFINITY;
  for (let k = 0; k < DAYS; k++) {
    if (rated[k] && days[k].risk < bestRisk) {
      bestRisk = days[k].risk;
      bestIndex = k;
    }
  }

  const { crop, inWindow, opensOn } = chooseCrop(input.windows, input.startDate, input.preferredCrop);
  const hasWindows = input.windows.some((w) => intervalsFor(w, start).length > 0);
  const windowNote = hasWindows && !inWindow ? noWindowSentence(crop, opensOn) : null;
  const forecastUsed = forecastDays > 0;
  const note = buildNote({
    engine,
    baseline,
    forecastUsed,
    forecastGiven: input.forecast !== null,
    unratedDays: rated.filter((r) => !r).length,
    lowConfidenceDays,
    plan,
    capacityDefaulted,
    us,
    windowNote,
  });

  const planting: Planting = {
    crop,
    days,
    bestDate: days[bestIndex].date,
    bucket: {
      currentPct: plan.currentShare === null ? 50 : Math.round(100 * plan.currentShare),
      plantLinePct: Math.round(100 * plan.plantLineShare),
      forecastMm: Math.round(forecastMm),
      capacityMm: Math.round(capacityMm),
    },
    modelNote: note,
  };
  const meta: PlantingMeta = {
    engine,
    forecastUsed,
    soilWater: plan.startSource,
    capacityDefaulted,
    lowConfidenceDays,
    recordYears: baseline ? baseline.recordYears : 0,
    crop,
    inWindow,
    windowNote,
  };
  return { planting, meta };
}

/** The 14 planting days for one point. See PlantingInput; never throws for missing data, only for a bad startDate. */
export function buildPlanting(input: PlantingInput): Planting {
  return buildPlantingDetailed(input).planting;
}

// ---------------------------------------------------------------- the model note

type NoteArgs = {
  engine: PlantingMeta["engine"];
  baseline: AnalogBaseline | null;
  forecastUsed: boolean;
  /** A forecast was passed in (it may still not reach the 14 days). */
  forecastGiven: boolean;
  unratedDays: number;
  lowConfidenceDays: number;
  plan: ReturnType<typeof planBucket>;
  capacityDefaulted: boolean;
  us: boolean;
  /** Said first when no usual planting window is open in the 14 days. */
  windowNote: string | null;
};

function buildNote(a: NoteArgs): string {
  const parts: string[] = [];
  if (a.windowNote) parts.push(a.windowNote);
  const thr = depth(DRY_DAY_MM, a.us);
  const spell = `A dry spell is ${DRY_SPELL_DAYS} or more days in a row with under ${thr} of rain a day, starting within ${HORIZON_DAYS} days of sowing.`;
  if (a.engine === "look-alike" && a.baseline) {
    parts.push(
      `Look-alike seasons: for each day, the share of the past ${a.baseline.recordYears} years in which a sowing within a week was followed by a ${DRY_SPELL_DAYS}-day dry spell${
        a.forecastUsed ? ", blended with the 16-day forecast" : ""
      }.`,
    );
    parts.push(spell);
    if (!a.forecastUsed) {
      parts.push(
        a.forecastGiven
          ? "The forecast does not reach these days, so these ratings use past seasons only."
          : "No forecast was available, so these ratings use past seasons only.",
      );
    }
    parts.push("No trained model is available for this place.");
    if (a.lowConfidenceDays > 0) {
      parts.push(
        `For ${a.lowConfidenceDays} of the ${DAYS} days only a few similar past years were on record, so treat those ratings as rough.`,
      );
    }
  } else if (a.engine === "forecast-only") {
    parts.push(
      `Forecast only: there is not enough past rainfall record here to find look-alike seasons, so each day is rated from the 16-day forecast alone. The part of the ${HORIZON_DAYS}-day window the forecast does not reach is assumed at a typical ${percent(UNSEEN_PRIOR)} dry-spell rate.${
        a.unratedDays > 0
          ? ` ${a.unratedDays} ${plural(a.unratedDays, "day", "days")} the forecast does not reach ${plural(a.unratedDays, "is", "are")} not rated.`
          : ""
      }`,
    );
    parts.push(spell);
    parts.push("No trained model is available for this place.");
  } else {
    parts.push(
      "Not enough data to rate planting days here: there is neither a usable past rainfall record nor a forecast for this place, so every day is shown as a neutral 50% and none is better than another.",
    );
    parts.push("No trained model is available for this place.");
  }

  const { plan } = a;
  const when = plan.readingDate;
  if (plan.startSource === "reading") {
    parts.push(
      plan.readingAgeDays !== null && plan.readingAgeDays > 0
        ? `Soil water starts from the NASA POWER root-zone wetness reading of ${when} and is moved forward with rain and evaporation.`
        : `Soil water is the NASA POWER root-zone wetness reading for ${when}.`,
    );
  } else if (plan.startSource === "past-years") {
    parts.push(
      when
        ? `The latest soil wetness reading (${when}) is more than ${STALE_DAYS} days old, so soil water starts from the typical level for this date in past years.`
        : "There is no recent soil wetness reading, so soil water starts from the typical level for this date in past years.",
    );
  } else if (plan.startSource === "recent-weather") {
    parts.push("There is no soil wetness record here, so soil water is estimated from the last 60 days of rain and temperature.");
  } else {
    parts.push("Soil water cannot be estimated here, so the gauge shows a neutral 50% that is not a measurement.");
  }
  if (a.capacityDefaulted) parts.push("Soil water capacity is a typical value: no soil survey here.");
  return parts.join(" ");
}
