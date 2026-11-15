// Strategy scoring and climate scenarios for any region. Pure, no I/O. Ports pipeline/rotation/scoring.py.
//
// METHOD (rule-based and transparent: every constant is named below so it can be cited and tuned)
// 1. Candidate rotations come from ./catalog.ts; crop traits from ./cropFacts.ts (FAO water needs and
//    rooting depths, SARE / NRCS cover-crop data).
// 2. The field's numbers come from FieldMetrics (./metrics.ts): its climate record, soil, slope and
//    bare months. Anything missing falls back to the region's typical value AND is listed in the card's
//    "gaps", so a guess is never shown as a measurement.
// 3. Each rotation is laid on a month timeline for one full cycle (./cover.ts). From it we derive bare
//    months, crop water need, residue, nitrogen fixed and needed, crop diversity, and how the crops' heat,
//    drought and frost tolerance match the field's climate. When the bare months of the current rotation
//    were observed from satellite greenness (sources.cover), an alternative's bare months are
//    observed x (modelled bare months of the alternative / modelled bare months of the current one).
// 4. Seven scores, each 0-100 with higher being better for the grower:
//      water       less seasonal crop water need, drought-tolerant crops where dry spells are common,
//                  rain that covers the summer crops' need, a penalty when the scenario cuts the supply
//      soil        residue and roots returned, months of living cover, perennial years
//      erosion     fewer bare months, especially in the erosive season, scaled by the erosion level
//      nitrogen    legume nitrogen + nitrogen scavenged - the fertilizer nitrogen the crops need
//      pests       distinct crops and plant families, no repeats of one crop, a perennial break,
//                  minus known pest interactions
//      climateFit  crop heat, drought and frost tolerance against heat days, dry spells and frost dates
//      market      how easy the crops are to sell (cropFacts marketScore, our own judgement) plus extra
//                  harvests per year, minus cover-crop costs
// 5. Scenarios change the climate inputs only (see applyScenario). `t` in a scenario key is summer
//    warming in degrees C (the pipeline's meaning), `r` is the change in rainfall in per cent. They are
//    simple sensitivity rules, not a climate model.

import { growingMonths, type Region } from "../../regions";
import { plural } from "../analysis/format";
import { HEAVY_RAIN_MM } from "../analysis/stats";
import type { ScoreKey, Source, Strategy, StrategyScores } from "../../types";
import { ASSUMED, CONTACT, REGION_GAPS } from "./assumed";
import { candidatesFor, type Candidate } from "./catalog";
import { coverFromYears } from "./cover";
import {
  crop,
  coverMonthsOf,
  cropSource,
  hasCrop,
  marketScoreOf,
  referenceSource,
  type Crop,
} from "./cropFacts";
import { resolveMetrics, type FieldMetrics, type ResolvedMetrics } from "./metrics";
import {
  isCover,
  isPerennial,
  isWinter,
  rotationName,
  sameCycle,
  sequenceToYears,
  yearsToSequence,
  type Years,
} from "./years";

export const SCORE_KEYS: readonly ScoreKey[] = ["water", "soil", "erosion", "nitrogen", "pests", "climateFit", "market"];

// ---------------------------------------------------------------- scenarios

/** All nine slider combinations: warming +0/+1/+2 C (summer) x rainfall 0/-10/-20 %. */
export const SCENARIO_KEYS: readonly string[] = [0, 1, 2].flatMap((t) => ["+0", "-10", "-20"].map((r) => `t+${t}_r${r}`));

const HEAT_DAYS_PCT_PER_C = 0.25; // heat days (32 C or hotter) grow about 25% per +1 C, plus a flat addition ...
const HEAT_DAYS_ADD_PER_C = 8; // ... e.g. 30 -> about 45 days at +1 C (a sensitivity rule, not a model)
const DRY_SPELL_PCT_PER_RAIN_PCT = 0.02; // each 1% less rain -> 2% more frequent 10+ day dry spells
const DRY_SPELL_PCT_PER_C = 0.05; // each +1 C -> 5% more (faster drying)
const ET_PCT_PER_C = 0.03; // reference ET rises about 2-4% per +1 C (FAO-56 Penman-Monteith sensitivity)
const FROST_FREE_DAYS_PER_C = 5; // a longer frost-free season per +1 C

export function parseScenario(key: string): { t: number; r: number } {
  const m = /^t([+-]?\d+(?:\.\d+)?)_r([+-]?\d+(?:\.\d+)?)$/.exec(key.trim());
  if (!m) throw new Error(`Bad scenario key ${key}; expected like t+2_r-10`);
  return { t: Number(m[1]), r: Number(m[2]) };
}

/** The climate inputs of the scores once a scenario has been applied. */
type Inputs = {
  heatDays: number;
  dryShare: number;
  frostFreeDays: number;
  /** Water supply relative to today: (1 + rain change) / (1 + extra evaporation). */
  waterSupply: number;
  growingRainMm: number | null;
};

function applyScenario(r: ResolvedMetrics, t: number, rainPct: number): Inputs {
  const factor = (1 + DRY_SPELL_PCT_PER_RAIN_PCT * Math.max(0, -rainPct)) * (1 + DRY_SPELL_PCT_PER_C * t);
  const waterSupply = (1 + rainPct / 100) / (1 + ET_PCT_PER_C * t);
  return {
    heatDays: Math.min(365, r.heatDays * (1 + HEAT_DAYS_PCT_PER_C * t) + HEAT_DAYS_ADD_PER_C * t),
    dryShare: Math.min(1, r.dryShare * factor),
    frostFreeDays: Math.min(365, r.frostFreeDays + FROST_FREE_DAYS_PER_C * t),
    waterSupply,
    // Growing-season rain net of the extra evaporation, for the "does rain cover the summer crops" term.
    growingRainMm: r.growingRainMm === null ? null : r.growingRainMm * waterSupply,
  };
}

// ---------------------------------------------------------------- constants

const DRY_REFERENCE = 0.3; // dry-spell share that counts as "normal pressure" (Charlotte-like)
const HEAT_REFERENCE = 40; // heat days per year that count as "normal pressure"
const IRRIGATED_DRY_FACTOR = 0.35; // irrigation takes most of the sting out of a dry spell (assumption)
const AWS_REFERENCE_MM = 150; // available water storage that counts as typical (assumption)
const TOL = { low: 0.2, medium: 0.5, high: 0.85 } as const;
const RESIDUE = { low: 1, medium: 2, high: 3, "very-high": 4 } as const;
const N_DEMAND = { none: 0, low: 0.25, medium: 0.6, high: 1 } as const;
const EROSION_K = { low: 3.5, medium: 5.5, high: 7.5 } as const; // erosion points lost per bare month
const COVER_COST: Record<string, number> = { "cereal-rye": 4, "crimson-clover": 2, "hairy-vetch": 5, "velvet-bean": 2 }; // market points per year
const COVER_COST_DEFAULT = 3;
const MAX_EVIDENCE = 7;
const COVER_WATER_BASE = 0.15; // share of a cover crop's water use counted against the rotation ...
const COVER_WATER_PER_DRY = 0.15; // ... plus this much per unit of dry-spell pressure
const RAIN_COVERAGE_WEIGHT = 20; // points lost when rain covers none of a drought-intolerant summer crop's need
const LB_PER_KG_HA = 1 / 1.12;
const MAX_STRATEGIES = 5;
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const FAO_WATER = "https://www.fao.org/4/s2022e/s2022e02.htm";
const FAO_ROOTS = "https://www.fao.org/4/x0490e/x0490e0e.htm";
const NASS_DATES = "https://esmis.nal.usda.gov/publication/usual-planting-and-harvesting-dates-us-field-crops";
const GIEWS_HND = "https://www.fao.org/giews/countrybrief/country.jsp?code=HND";

// ---------------------------------------------------------------- small helpers

const clamp = (v: number): number => Math.round(Math.max(0, Math.min(100, v)));
const mid = (pair: readonly number[]): number => (pair.length ? (pair[0] + pair[pair.length - 1]) / 2 : 0);
const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
const mean = (xs: readonly number[]): number => (xs.length ? sum(xs) / xs.length : 0);
const SUMMER_KINDS: readonly string[] = ["cash", "forage"];

function mdToDoy(md: string | null): number | null {
  if (!md || !/^\d{2}-\d{2}$/.test(md)) return null;
  const [m, d] = md.split("-").map(Number);
  const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (m < 1 || m > 12) return null;
  return sum(days.slice(0, m - 1)) + Math.min(d, days[m - 1]);
}

function fmtMd(md: string | null): string | null {
  if (!mdToDoy(md) || !md) return null;
  const [m, d] = md.split("-").map(Number);
  return `${MONTH_SHORT[m - 1]} ${d}`;
}

/** [12, 1, 2, 3] -> "December to March" (wraps the year); a split set is listed. */
function monthSpan(months: readonly number[]): string {
  const ms = [...new Set(months)].sort((a, b) => a - b);
  if (ms.length === 0) return "no months";
  if (ms.length === 12) return "all year";
  for (const start of ms) {
    const seq = ms.map((_, i) => ((start - 1 + i) % 12) + 1);
    if ([...seq].sort((a, b) => a - b).join() === ms.join()) {
      return seq.length === 1 ? MONTH_NAMES[seq[0] - 1] : `${MONTH_NAMES[seq[0] - 1]} to ${MONTH_NAMES[seq[seq.length - 1] - 1]}`;
    }
  }
  return ms.map((m) => MONTH_NAMES[m - 1]).join(", ");
}

const mmText = (v: number, us: boolean): string => (us ? `${Math.round(v / 25.4)} inches` : `${Math.round(v)} mm`);
const nText = (kgHa: number, us: boolean): string =>
  us ? `${Math.round(kgHa * LB_PER_KG_HA)} lb N per acre` : `${Math.round(kgHa)} kg N/ha`;

const dedupe = (xs: readonly string[]): string[] => [...new Set(xs)];

// ---------------------------------------------------------------- rotation profile (calendar)

type Profile = {
  years: number;
  barePerYear: number;
  winterBarePerYear: number;
  bareMonths: number[];
  cashNeedMm: number;
  summerNeedMm: number;
  coverNeedMm: number;
  residue: number;
  nFixed: number;
  nScavenged: number;
  nDemand: number;
  heatTol: number;
  droughtTol: number;
  distinctCash: number;
  families: number;
  coverKeys: string[];
  cashKeys: string[];
  perennialYears: number;
  maxRun: number;
  cashPerYear: number;
  allKeys: string[];
};

/** The months bare soil is most exposed to heavy rain: Nov-Mar, or the rains themselves in the tropics. */
function erosiveMonths(region: Region, shift: number): number[] {
  if (region === "choluteca" || region === "dry-corridor" || region === "tropical") return growingMonths(region, shift);
  return [11, 12, 1, 2, 3].map((m) => ((((m - 1 + Math.round(shift)) % 12) + 12) % 12) + 1);
}

function profileOf(years: Years, region: Region, shift: number): Profile {
  const n = Math.max(1, years.length);
  const timeline = coverFromYears(years, region, shift, erosiveMonths(region, shift));
  const keys = years.flatMap((y) => y);
  const crops: Crop[] = keys.map((k) => crop(k));
  const cash = keys.filter((k) => SUMMER_KINDS.includes(crop(k).kind));
  const covers = keys.filter((k) => isCover(k));
  const summer = cash.filter((k) => !isWinter(k));
  const perennialYears = years.filter((y) => y.some(isPerennial)).length;

  // tolerance averages over crops growing in the warm season, weighted by water need
  const warm = [...summer, ...covers.filter((k) => !isWinter(k))];
  const w = warm.map((k) => Math.max(1, mid(crop(k).waterNeedMm)));
  const wsum = sum(w);
  const heatTol = warm.length ? sum(warm.map((k, i) => TOL[crop(k).heatTolerance] * w[i])) / wsum : 0.5;
  const droughtTol = warm.length ? sum(warm.map((k, i) => TOL[crop(k).droughtTolerance] * w[i])) / wsum : 0.5;

  // longest run of the same cash crop in consecutive years (cyclic)
  const yearlyMain: (string | null)[] = years.map(
    (y) => y.find((k) => SUMMER_KINDS.includes(crop(k).kind) && !isWinter(k)) ?? y.find((k) => SUMMER_KINDS.includes(crop(k).kind)) ?? null,
  );
  let maxRun = 1;
  if (new Set(yearlyMain).size <= 1) {
    maxRun = crop(yearlyMain[0] ?? "corn").lifecycle !== "perennial" ? 3 : 1;
  } else {
    let run = 1;
    const seq = [...yearlyMain, ...yearlyMain];
    for (let i = 1; i < seq.length; i++) {
      const a = seq[i - 1];
      const b = seq[i];
      run = a === b && crop(a ?? "corn").lifecycle !== "perennial" ? run + 1 : 1;
      maxRun = Math.max(maxRun, Math.min(run, yearlyMain.length));
    }
  }

  return {
    years: n,
    barePerYear: timeline.barePerYear,
    winterBarePerYear: timeline.erosiveBarePerYear,
    bareMonths: timeline.bareMonths,
    cashNeedMm: sum(cash.map((k) => mid(crop(k).waterNeedMm))) / n,
    summerNeedMm: sum(summer.map((k) => mid(crop(k).waterNeedMm))) / n,
    coverNeedMm: sum(covers.map((k) => mid(crop(k).waterNeedMm))) / n,
    residue: sum(crops.map((c) => RESIDUE[c.residue] + (c.lifecycle === "perennial" ? 1.5 : 0))) / n,
    nFixed: sum(crops.map((c) => mid(c.nitrogenFixedKgHa))) / n,
    nScavenged: sum(crops.map((c) => mid(c.nitrogenScavengedKgHa))) / n,
    nDemand: sum(cash.map((k) => N_DEMAND[crop(k).nitrogenDemand])) / n,
    heatTol,
    droughtTol,
    distinctCash: new Set(cash).size,
    families: new Set(crops.map((c) => c.family)).size,
    coverKeys: covers,
    cashKeys: cash,
    perennialYears,
    maxRun,
    cashPerYear: cash.length / n,
    allKeys: keys,
  };
}

/** True when crop `first` (planted in year i) is followed by `then` in the next year of the cycle. */
function follows(years: Years, first: string, then: string): boolean {
  const n = years.length;
  return years.some((yr, i) => yr.includes(first) && years[(i + 1) % n].includes(then));
}

// ---------------------------------------------------------------- scores

type Detail = {
  bare: number;
  winterBare: number;
  need: number;
  nFixed: number;
  dryPressure: number;
  heatPressure: number;
  pestFlags: string[];
  climateFlags: string[];
};

function scoreRotation(
  years: Years,
  prof: Profile,
  curProf: Profile,
  r: ResolvedMetrics,
  inp: Inputs,
): { scores: StrategyScores; detail: Detail } {
  const region = r.region;
  // Soil that stores more water softens a dry spell; one that stores less sharpens it.
  const awsFactor = r.awsMm === null ? 1 : 1 - Math.max(-0.15, Math.min(0.2, (r.awsMm - AWS_REFERENCE_MM) / 400));
  let dryPressure = Math.min(2, (inp.dryShare + (r.drying ? 0.05 : 0)) / DRY_REFERENCE) * awsFactor;
  if (r.irrigated) dryPressure *= IRRIGATED_DRY_FACTOR;
  const heatPressure = Math.min(1.5, inp.heatDays / HEAT_REFERENCE);
  const supply = inp.waterSupply;

  // bare months anchored to the satellite record, when there is one
  let bare: number;
  let winterBare: number;
  if (r.observedBare) {
    const obs = r.observedBareMonths.length;
    bare = curProf.barePerYear > 0 ? obs * (prof.barePerYear / curProf.barePerYear) : prof.barePerYear;
    const winterShare = prof.barePerYear > 0 ? prof.winterBarePerYear / prof.barePerYear : 0;
    winterBare = bare * winterShare;
  } else {
    bare = prof.barePerYear;
    winterBare = prof.winterBarePerYear;
  }
  bare = Math.max(0, Math.min(12, bare));

  // water: cover crops mostly use off-season rain the cash crop cannot, so their use counts more when dry spells are common
  const need = prof.cashNeedMm + prof.coverNeedMm * (COVER_WATER_BASE + COVER_WATER_PER_DRY * dryPressure);
  let water = 100 - 0.1 * (need - 350);
  water += 25 * (prof.droughtTol - 0.5) * (0.5 + 0.5 * dryPressure);
  water += Math.min(6, (3 * prof.coverKeys.length) / prof.years); // infiltration and mulch under covers
  if (!r.irrigated && inp.growingRainMm !== null && prof.summerNeedMm > 0) {
    const coverage = inp.growingRainMm / prof.summerNeedMm;
    if (coverage < 1) water -= (1 - coverage) * (1 - prof.droughtTol) * RAIN_COVERAGE_WEIGHT;
  }
  if (supply < 1) water -= (1 / supply - 1) * need * 0.08;

  // soil
  const coveredFrac = (12 - bare) / 12;
  const soil = 70 * (1 - Math.exp(-prof.residue / 4)) + 30 * coveredFrac + (25 * prof.perennialYears) / prof.years;

  // erosion
  const k = EROSION_K[r.erosionLevel];
  const erosion = 100 - k * bare - 2.5 * winterBare + (5 * prof.perennialYears) / prof.years;

  // nitrogen
  const nitrogen = 50 + 0.35 * prof.nFixed + 0.15 * prof.nScavenged - 30 * prof.nDemand;

  // pests
  const keys = prof.allKeys;
  let pests =
    30 +
    14 * (prof.distinctCash - 1) +
    8 * (prof.families - 1) +
    6 * Math.min(2, new Set(prof.coverKeys).size) +
    (prof.perennialYears ? 20 : 0) -
    12 * (prof.maxRun - 1);
  const pestFlags: string[] = [];
  if (keys.includes("hairy-vetch") && (follows(years, "hairy-vetch", "soybean") || follows(years, "hairy-vetch", "soybean-dc"))) {
    pests -= 10;
    pestFlags.push("vetch-soy");
  }
  if (keys.includes("red-clover") && (follows(years, "red-clover", "soybean") || follows(years, "red-clover", "soybean-dc"))) {
    pests -= 6;
    pestFlags.push("redclover-soy");
  }
  if (keys.includes("crimson-clover") && (keys.includes("corn") || keys.includes("maize"))) {
    pests -= 3;
    pestFlags.push("clover-earworm");
  }
  if (keys.includes("cereal-rye") && (follows(years, "cereal-rye", "corn") || follows(years, "cereal-rye", "maize"))) {
    pests -= 3;
    pestFlags.push("rye-armyworm");
  }
  if (keys.includes("wheat") && years.some((y) => y.includes("corn") && y.includes("wheat"))) {
    pests -= 4;
    pestFlags.push("scab");
  }
  if (keys.includes("wheat") && keys.includes("soybean-dc")) {
    pests -= 3;
    pestFlags.push("hessian");
  }
  if (keys.includes("cereal-rye") && (keys.includes("soybean") || keys.includes("soybean-dc"))) {
    pests += 3;
    pestFlags.push("rye-scn");
  }

  // climate fit
  const warmKeys = keys.filter((k2) => (SUMMER_KINDS.includes(crop(k2).kind) || isCover(k2)) && !isWinter(k2));
  const heatPen = warmKeys.length ? mean(warmKeys.map((k2) => heatPressure * (1 - TOL[crop(k2).heatTolerance]) * 20)) : 0;
  const dryPen = warmKeys.length ? mean(warmKeys.map((k2) => dryPressure * (1 - TOL[crop(k2).droughtTolerance]) * 30)) : 0;
  let climate = 100 - heatPen - dryPen;
  const climateFlags: string[] = [];
  if (inp.frostFreeDays < 300) {
    const lvl = ({ low: 0.3, medium: 0.6, high: 1 } as const)[r.frostLevel];
    const winter = keys.filter((k2) => isWinter(k2));
    if (winter.length) climate -= mean(winter.map((k2) => (1 - TOL[crop(k2).frostTolerance]) * 10 * lvl));
    if (keys.includes("soybean-dc")) {
      const early = mdToDoy(r.firstFallFrostEarly) ?? 300;
      climate -= early < (mdToDoy("10-20") as number) ? 10 : 3;
      climateFlags.push("dc-frost");
      climate -= 5 * dryPressure; // June dry spells hit double-crop emergence
      climateFlags.push("dc-june-dry");
    }
    if (follows(years, "soybean", "corn") && years.some((y) => y.includes("crimson-clover") && y.includes("soybean"))) {
      climate -= 6;
      climateFlags.push("clover-late");
    }
  }
  if ((region === "choluteca" || region === "dry-corridor" || region === "tropical") && keys.includes("velvet-bean")) {
    climate -= 6 * Math.max(0, dryPressure - 1); // a long dry season may stunt mucuna (documented in the humid north)
    climateFlags.push("mucuna-dry");
  }

  // market
  const cashKeys = prof.cashKeys;
  let market = cashKeys.length ? mean(cashKeys.map((k2) => marketScoreOf(k2, region))) : 20;
  market += 8 * Math.max(0, prof.cashPerYear - 1);
  market -= sum(prof.coverKeys.map((k2) => COVER_COST[k2] ?? COVER_COST_DEFAULT)) / prof.years;

  const scores: StrategyScores = {
    water: clamp(water),
    soil: clamp(soil),
    erosion: clamp(erosion),
    nitrogen: clamp(nitrogen),
    pests: clamp(pests),
    climateFit: clamp(climate),
    market: clamp(market),
  };
  return {
    scores,
    detail: { bare, winterBare, need, nFixed: prof.nFixed, dryPressure, heatPressure, pestFlags, climateFlags },
  };
}

// ---------------------------------------------------------------- the set of rotations

type Rot = Candidate & { isCurrent: boolean; sourceLabel?: string };

type Assembled = {
  rots: Rot[];
  /** Notes about the current rotation (crops left out, an assumed rotation). */
  notes: string[];
  assumed: boolean;
  label: string;
};

function assemble(
  region: Region,
  current: { label: string; sequence: string[] },
  candidates: readonly Candidate[],
  source: Source | null,
): Assembled {
  const parsed = sequenceToYears(current.sequence, region);
  const notes = [...parsed.notes];
  let years: Years = parsed.years;
  let assumed = false;
  if (years.length === 0) {
    years = ASSUMED[region].years.map((y) => [...y]);
    assumed = true;
    notes.push(`No usable crop history, so your current rotation was assumed to be ${ASSUMED[region].label.toLowerCase()}.`);
  }
  const label = assumed ? ASSUMED[region].label : current.label.trim() || rotationName(years, region);
  const text = {
    summary: source
      ? "What your field grows now, as the USDA crop map records it each year."
      : "What your field is assumed to grow now: no crop record was available for this point.",
    hypothesis: "The baseline every alternative is compared with.",
  };

  // When a crop of the current rotation had to be left out, what is scored is not what the field grows:
  // keep it as its own "current" card instead of passing it off as a catalog entry.
  const match = parsed.notes.length > 0 ? -1 : candidates.findIndex((c) => sameCycle(c.years, years));
  const rots: Rot[] = [];
  if (match >= 0) {
    const c = candidates[match];
    rots.push({ ...c, name: label, ...text, benefits: [], gaps: [], checkLocally: [], isCurrent: true, sourceLabel: label });
  } else {
    rots.push({
      id: "current",
      name: label,
      sequence: yearsToSequence(years, region),
      years,
      ...text,
      benefits: [],
      gaps: [],
      checkLocally: [],
      isCurrent: true,
      sourceLabel: label,
    });
  }
  const seen = new Set<string>([rots[0].id]);
  candidates.forEach((c, i) => {
    if (i === match || seen.has(c.id) || sameCycle(c.years, years)) return;
    if (rots.some((x) => sameCycle(x.years, c.years))) return;
    seen.add(c.id);
    rots.push({ ...c, isCurrent: false });
  });
  return { rots: rots.slice(0, MAX_STRATEGIES), notes, assumed, label };
}

// ---------------------------------------------------------------- text

type Evidence = { text: string; source: Source };

const WEAK_NAMES: Record<string, string> = {
  water: "water use",
  soil: "soil building",
  erosion: "erosion cover",
  nitrogen: "nitrogen",
  pests: "pest-cycle break",
  climateFit: "heat and frost fit",
  market: "market",
};

function fieldEvidence(r: ResolvedMetrics, years: Years, det: Detail, curDet: Detail, isCurrent: boolean): Evidence[] {
  const ev: Evidence[] = [];
  const src = r.sources;
  if (r.observedBare && src.cover) {
    const nBare = r.observedBareMonths.length;
    let txt = nBare
      ? `Your field is bare about ${plural(nBare, "month")} a year now (${monthSpan(r.observedBareMonths)})`
      : "Your field shows green cover in every month now";
    if (!isCurrent && Math.abs(det.bare - curDet.bare) >= 0.5) txt += `; this rotation is estimated at about ${det.bare.toFixed(0)}`;
    ev.push({ text: `${txt}.`, source: src.cover });
  }
  if (r.hasClimate && src.climate) {
    if (r.dryShare > 0) {
      let txt = `A 10+ day dry spell shows up in about ${(r.dryShare * 100).toFixed(0)}% of growing-season months`;
      if (r.dryChange !== null && r.dryChange >= 1.2) txt += `, ${r.dryChange.toFixed(1)}x as often since 2010 as before`;
      ev.push({ text: `${txt}.`, source: src.climate });
    }
    if (r.heatDays >= 1) {
      const thr = r.us ? "90 °F" : "32 °C";
      const n = Math.round(r.heatDays);
      ev.push({ text: `About ${plural(n, "day")} a year ${n === 1 ? "reaches" : "reach"} ${thr} or hotter.`, source: src.climate });
    }
    const bits: string[] = [];
    if ((r.rainTrendDir === "up" || r.rainTrendDir === "down") && r.rainTrendPct !== null) {
      bits.push(`yearly rain ${r.rainTrendDir} about ${Math.abs(r.rainTrendPct).toFixed(0)}% per decade`);
    }
    if (r.soilWetTrendDir === "up" || r.soilWetTrendDir === "down") bits.push(`soil moisture trending ${r.soilWetTrendDir}`);
    if (bits.length) ev.push({ text: `Water trend: ${bits.join(", ")}.`, source: src.climate });
    if (r.heavyRainDays !== null && r.heavyRainDays >= 1) {
      // Same threshold the days were counted with (HEAVY_RAIN_MM = 25 mm), written in the field's units.
      const n = Math.round(r.heavyRainDays);
      const thresh = r.us ? `${Math.round(HEAVY_RAIN_MM / 25.4)} inch` : `${HEAVY_RAIN_MM} mm`;
      ev.push({
        text: `About ${n} ${n === 1 ? "day a year brings" : "days a year bring"} over ${thresh} of rain.`,
        source: src.climate,
      });
    }
  }
  if (src.slope && r.slopePct !== null) {
    ev.push({
      text: `Slope averages about ${r.slopePct.toFixed(0)}% here; erosion risk on bare soil is ${r.erosionLevel}.`,
      source: src.slope,
    });
  }
  if (src.soil && (r.kFactor !== null || r.awsMm !== null)) {
    const bits: string[] = [];
    if (r.kFactor !== null) bits.push(`soil erodibility (K factor) is ${r.kFactor.toFixed(2)}`);
    if (r.awsMm !== null) bits.push(`the soil can store about ${mmText(r.awsMm, r.us)} of plant-available water`);
    const sentence = bits.join(" and ");
    ev.push({ text: `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`, source: src.soil });
  }
  if (!r.observedBare) {
    // The bare-month estimate then comes from the crop calendar, so say where the calendar comes from.
    const tropics = r.region === "choluteca" || r.region === "dry-corridor" || r.region === "tropical";
    const cal = referenceSource(tropics ? GIEWS_HND : NASS_DATES);
    if (cal) {
      ev.push({
        text: tropics
          ? "Bare months are modelled from a typical rainy-season crop calendar (primera and postrera, moved to this place's rains), not measured by satellite."
          : "Bare months are modelled from typical planting and harvest dates (USDA NASS Usual Planting and Harvesting Dates), not measured by satellite.",
        source: cal,
      });
    }
  }
  const keys = years.flat();
  if (r.hasClimate && src.climate && r.firstFallFrost && (keys.includes("soybean-dc") || keys.includes("crimson-clover"))) {
    const f = fmtMd(r.firstFallFrost);
    if (f) ev.push({ text: `First fall frost usually comes around ${f}.`, source: src.climate });
  }
  return ev;
}

function cropEvidence(years: Years, prof: Profile, r: ResolvedMetrics): Evidence[] {
  const us = r.us;
  const ev: Evidence[] = [];
  const seen = new Set<string>();
  for (const k of prof.allKeys) {
    if (seen.has(k)) continue;
    seen.add(k);
    const c = crop(k);
    if (c.kind === "cover") {
      // Only cite a page that states the number (SARE / NRCS cover-crop guides). Covers whose evidence comes from
      // publishers outside the Source provider enum (mucuna: IDRC / CIMMYT) get no evidence chip: their facts
      // still appear in benefits and gaps.
      const s = cropSource(k, ["sare.org", "plants.sc.egov"]);
      if (!s || !["sare.org", "plants.sc.egov"].some((h) => s.url.includes(h))) continue;
      const short = c.name.split(" (")[0];
      let txt: string;
      if (c.nitrogenFixing) {
        const [lo, hi] = c.nitrogenFixedKgHa;
        txt = `${short} can supply about ${nText(lo, us).split(" ")[0]}-${nText(hi, us)} to the next crop.`;
      } else if (mid(c.nitrogenScavengedKgHa) > 0) {
        const [lo, hi] = c.nitrogenScavengedKgHa;
        const amount = us ? `${Math.round(lo * LB_PER_KG_HA)}-${Math.round(hi * LB_PER_KG_HA)} lb per acre` : `${lo}-${hi} kg/ha`;
        const months = coverMonthsOf(k, r.region, r.shift);
        txt = `${short} covers the soil ${monthSpan(months)} and typically holds ${amount} of leftover nitrogen over winter.`;
      } else {
        txt = `${short} covers the soil ${monthSpan(coverMonthsOf(k, r.region, r.shift))}.`;
      }
      ev.push({ text: txt, source: s });
    }
    for (const line of c.evidenceLines ?? []) {
      const s = referenceSource(line.url);
      if (s) ev.push({ text: line.text, source: s });
    }
  }
  // water need of the cash crops (FAO Table 5)
  const fao = referenceSource(FAO_WATER);
  const cash = dedupe(prof.cashKeys).filter((k) => {
    const c = crop(k);
    return c.citations.includes(FAO_WATER) && !c.estimates.some((e) => e.includes("waterNeedMm"));
  });
  if (fao && cash.length) {
    const parts = cash.slice(0, 3).map((k) => {
      const [lo, hi] = crop(k).waterNeedMm;
      const label = crop(k).label;
      return us ? `${label} ${Math.round(lo / 25.4)}-${mmText(hi, true)}` : `${label} ${lo}-${hi} mm`;
    });
    ev.push({ text: `Seasonal crop water need (FAO): ${parts.join("; ")}.`, source: fao });
  }
  const roots = referenceSource(FAO_ROOTS);
  if (roots) {
    const deep = dedupe(prof.cashKeys).filter((k) => {
      const c = crop(k);
      return c.citations.includes(FAO_ROOTS) && !c.estimates.some((e) => e.includes("rootDepthM"));
    });
    if (deep.length) {
      const parts = deep.slice(0, 3).map((k) => {
        const [lo, hi] = crop(k).rootDepthM;
        return `${crop(k).label} ${lo.toFixed(1)}-${hi.toFixed(1)} m`;
      });
      ev.push({ text: `Rooting depth (FAO-56): ${parts.join("; ")}.`, source: roots });
    }
  }
  return ev;
}

function whyText(rot: Rot, scores: StrategyScores, cur: StrategyScores, r: ResolvedMetrics, det: Detail, curDet: Detail, label: string): string {
  if (rot.isCurrent) {
    const weak = SCORE_KEYS.filter((k) => k !== "market")
      .map((k) => [scores[k], k] as const)
      .sort((a, b) => a[0] - b[0])
      .slice(0, 2);
    const lead = r.sources.cropHistory
      ? `This is what your field grows now (${label}, from the ${r.sources.cropHistory.dataset}).`
      : `We assume your field grows ${label.toLowerCase()} now, because no crop record was available for this point.`;
    return (
      `${lead} We score it the same way as the options, so you can compare. ` +
      `Its weakest points here are ${WEAK_NAMES[weak[0][1]]} and ${WEAK_NAMES[weak[1][1]]}.`
    );
  }
  const reasons: [number, string][] = [];
  const dBare = curDet.bare - det.bare;
  if (dBare >= 1 && scores.erosion - cur.erosion > 0) {
    const now = r.observedBare ? r.observedBareMonths.length : curDet.bare;
    const span = r.observedBare && r.observedBareMonths.length ? ` (${monthSpan(r.observedBareMonths)})` : "";
    reasons.push([
      scores.erosion - cur.erosion + 5,
      `Your field is bare about ${plural(Math.round(now), "month")} a year${span}; this rotation cuts that to about ${det.bare.toFixed(0)}.`,
    ]);
  }
  if (scores.water - cur.water >= 4) {
    const dry = r.dryShare;
    const dNeed = curDet.need - det.need;
    reasons.push([
      scores.water - cur.water,
      dNeed > 10
        ? `Dry spells hit about ${(dry * 100).toFixed(0)}% of growing-season months; it needs about ${mmText(dNeed, r.us)} less water a year.`
        : `Dry spells hit about ${(dry * 100).toFixed(0)}% of growing-season months, and its crops handle them better.`,
    ]);
  }
  if (scores.nitrogen - cur.nitrogen >= 5 && !/nitrogen/i.test(rot.hypothesis)) {
    const legume = det.nFixed - curDet.nFixed >= 15;
    reasons.push([
      scores.nitrogen - cur.nitrogen,
      legume ? "A legume adds nitrogen, so the next crop needs less fertilizer." : "The cover holds leftover nitrogen over winter, so less of it washes away.",
    ]);
  }
  if (scores.climateFit - cur.climateFit >= 4) {
    const thr = r.us ? "90 °F" : "32 °C";
    reasons.push([scores.climateFit - cur.climateFit, `About ${plural(Math.round(r.heatDays), "day")} a year ${Math.round(r.heatDays) === 1 ? "passes" : "pass"} ${thr}; these crops tolerate heat and drought better.`]);
  }
  if (scores.soil - cur.soil >= 6 && !reasons.some(([, t]) => t.includes("bare"))) {
    reasons.push([scores.soil - cur.soil, "More roots and residue go back into the soil, building organic matter."]);
  }
  if (scores.pests - cur.pests >= 8) reasons.push([scores.pests - cur.pests, "More different crops break pest, disease and weed cycles."]);
  if (scores.market - cur.market >= 4) reasons.push([scores.market - cur.market, "It adds harvests you can sell."]);
  reasons.sort((a, b) => b[0] - a[0]);
  const text = reasons.slice(0, 2).map(([, t]) => t).join(" ");
  return text ? `${text} ${rot.hypothesis}`.trim() : rot.hypothesis;
}

function benefitsText(rot: Rot, scores: StrategyScores, prof: Profile, curProf: Profile, det: Detail, curDet: Detail, r: ResolvedMetrics): string[] {
  const out: string[] = [];
  if (rot.isCurrent) {
    out.push("No new equipment, seed or markets needed: you already know how to grow it.");
    const best = SCORE_KEYS.reduce((a, b) => (scores[b] > scores[a] ? b : a));
    out.push(`Its strongest score here is ${WEAK_NAMES[best]} (${scores[best]}/100).`);
    return out;
  }
  const dBare = curDet.bare - det.bare;
  if (dBare >= 0.5) out.push(dBare >= 1.5 ? `About ${dBare.toFixed(0)} fewer bare months a year than now.` : "About one fewer bare month a year than now.");
  const dNeed = curDet.need - det.need;
  if (dNeed >= 25) out.push(`Uses roughly ${mmText(dNeed, r.us)} less water a year.`);
  const dN = prof.nFixed - curProf.nFixed;
  if (dN >= 15) out.push(`Adds about ${nText(dN, r.us)} a year from legumes (an estimate from our crop table).`);
  if (prof.cashPerYear > curProf.cashPerYear + 0.2) out.push("More harvests per year to sell.");
  for (const b of rot.benefits) if (!out.includes(b)) out.push(b);
  if (out.length === 0) out.push("A different mix of crops: compare the scores to see what changes most.");
  return out.slice(0, 5);
}

function gapsText(rot: Rot, prof: Profile, r: ResolvedMetrics, asm: Assembled): string[] {
  const out: string[] = [...rot.gaps.slice(0, 3)];
  if (rot.isCurrent) out.push(...asm.notes);
  for (const k of dedupe(prof.allKeys)) {
    const c = crop(k);
    if (c.kind === "cover" && c.estimates.some((e) => e.includes("waterNeedMm"))) {
      out.push(`Water use of ${c.label.replace(" (cover)", "")} is a rough estimate, not a measured value.`);
    }
  }
  for (const d of r.defaults.slice(0, 2)) out.push(`Missing field data: ${d}.`);
  if (asm.assumed || r.sources.cropHistory === null) {
    out.push("No field-level crop record was available for this point, so your current rotation is an assumption.");
  }
  if (r.irrigated) out.push("This field is treated as irrigated, so water scores count the water crops need rather than dry-spell risk.");
  out.push(...(REGION_GAPS[r.region] ?? []));
  out.push(
    r.hasClimate
      ? "Scores come from a crop facts table and the climate record for this point, not from trials on your field."
      : "Scores come from a crop facts table and typical values for the region, not from trials on your field.",
  );
  out.push("Market scores are general judgements here: local prices were not available for this run.");
  return dedupe(out).slice(0, 6);
}

function checkText(rot: Rot, prof: Profile, det: Detail, r: ResolvedMetrics): string[] {
  const out: string[] = [...rot.checkLocally];
  const flags = new Set([...det.pestFlags, ...det.climateFlags]);
  if (flags.has("vetch-soy")) out.push("Hairy vetch can raise soybean cyst and root-knot nematodes: test soil before using it ahead of soybean.");
  if (flags.has("redclover-soy")) out.push("Kill red clover completely before soybean: bud blight can pass to soybean through volunteer clover (SARE).");
  if (flags.has("dc-june-dry") || flags.has("dc-frost")) {
    out.push("Double-crop soybean needs June rain to emerge and a late enough first frost; ask about the latest safe planting date.");
  }
  if (flags.has("mucuna-dry") && !out.some((x) => x.includes("dry season"))) out.push("Check whether mucuna survives your long dry season.");
  if (rot.isCurrent) out.push(`Ask ${CONTACT[r.region]} which single change would help your field most.`);
  if (prof.allKeys.includes("soybean") || prof.allKeys.includes("soybean-dc")) {
    out.push("A soil nematode assay is the only way to track soybean cyst nematode.");
  }
  if (out.length === 0) out.push(`Ask ${CONTACT[r.region]} how this rotation fits your field.`);
  return dedupe(out).slice(0, 5);
}

// ---------------------------------------------------------------- entry points

type Computed = {
  asm: Assembled;
  profs: Profile[];
  results: { scores: StrategyScores; detail: Detail }[];
  resolved: ResolvedMetrics;
};

function compute(
  m: FieldMetrics,
  current: { label: string; sequence: string[] },
  candidates: readonly Candidate[],
  t: number,
  rainPct: number,
): Computed {
  const resolved = resolveMetrics(m);
  const usable = candidates.filter((c) => c.years.flat().every(hasCrop));
  let asm = assemble(m.region, current, usable, m.sources.cropHistory);
  if (asm.rots.length < 3) {
    // Too few candidates were passed in: add the region's own catalog so a field always has options to compare.
    const fuller = [...usable, ...candidatesFor(m.region, current).filter((c) => c.years.flat().every(hasCrop))];
    asm = assemble(m.region, current, fuller, m.sources.cropHistory);
  }
  const inputs = applyScenario(resolved, t, rainPct);
  const profs = asm.rots.map((x) => profileOf(x.years, m.region, resolved.shift));
  const results = asm.rots.map((x, i) => scoreRotation(x.years, profs[i], profs[0], resolved, inputs));
  return { asm, profs, results, resolved };
}

/**
 * The strategy cards for one field: the current rotation first (isCurrent true), then the region's
 * alternatives. 3 to 5 cards, exactly one current. A current rotation that matches no candidate is
 * added with id "current". Never throws on missing data: gaps are named in each card's `gaps`.
 */
export function buildStrategies(
  m: FieldMetrics,
  current: { label: string; sequence: string[] },
  candidates: Candidate[],
): Strategy[] {
  const { asm, profs, results, resolved } = compute(m, current, candidates, 0, 0);
  const cur = results[0];
  const label = asm.label;
  const cropCitation = resolved.sources.cropHistory;
  return asm.rots.map((rot, i) => {
    const { scores, detail } = results[i];
    const prof = profs[i];
    const fieldEv = fieldEvidence(resolved, rot.years, detail, cur.detail, rot.isCurrent);
    const cropEv = cropEvidence(rot.years, prof, resolved);
    let evidence = [...fieldEv.slice(0, 4), ...cropEv.slice(0, 3)];
    evidence = [...evidence, ...fieldEv.slice(4), ...cropEv.slice(3)].slice(0, Math.max(evidence.length, MAX_EVIDENCE));
    if (rot.isCurrent && cropCitation) {
      evidence.unshift({ text: `Crop history on this field: ${label}.`, source: cropCitation });
    }
    return {
      id: rot.id,
      name: rot.name,
      sequence: rot.sequence,
      isCurrent: rot.isCurrent,
      summary: rot.summary,
      scores,
      why: whyText(rot, scores, cur.scores, resolved, detail, cur.detail, label),
      evidence: evidence.slice(0, MAX_EVIDENCE + 1),
      benefits: benefitsText(rot, scores, prof, profs[0], detail, cur.detail, resolved),
      gaps: gapsText(rot, prof, resolved, asm),
      checkLocally: checkText(rot, prof, detail, resolved),
    };
  });
}

/**
 * Scores for every strategy under the nine scenarios t+{0,1,2}_r{+0,-10,-20}: key -> strategy id -> scores.
 * `t` is summer warming in degrees C, `r` the change in rainfall in per cent. t+0_r+0 equals the cards' scores.
 */
export function buildScenarios(
  m: FieldMetrics,
  current: { label: string; sequence: string[] },
  candidates: Candidate[],
): Record<string, Record<string, StrategyScores>> {
  const out: Record<string, Record<string, StrategyScores>> = {};
  for (const key of SCENARIO_KEYS) {
    const { t, r } = parseScenario(key);
    const { asm, results } = compute(m, current, candidates, t, r);
    const row: Record<string, StrategyScores> = {};
    asm.rots.forEach((rot, i) => {
      row[rot.id] = results[i].scores;
    });
    out[key] = row;
  }
  return out;
}
