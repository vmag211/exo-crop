// Pure strategy ranking for F3/F4. No I/O, safe on server and client.
//
// WEIGHTING (overall fit, 0-100)
// 1. Each strategy has seven 0-100 scores (water, soil, erosion, nitrogen, pests, climateFit, market).
//    If a scenario is active, its per-strategy scores (data/scenarios.json) replace strategy.scores.
// 2. The six priority sliders (0-5) weight these criteria:
//      water    -> scores.water
//      soil     -> scores.soil
//      erosion  -> scores.erosion
//      nitrogen -> scores.nitrogen
//      income   -> scores.market
//      forage   -> a derived forage score: 100 if the strategy contains hay / pasture / grazing,
//                  60 if it has a grazeable cover crop (rye, clover, vetch, oats, ...), 20 otherwise.
//                  (The contract has no forage score, so this is the "pasture/hay bonus".)
//    pests and climateFit are not on a slider; they always count with a fixed BASELINE_WEIGHT
//    so agronomic soundness never drops out of the ranking.
//    If every slider is 0, all six sliders are treated as equal (balanced).
//    base = sum(weight_i * score_i) / sum(weight_i)
// 3. Limit switches subtract flat penalties when a strategy needs something the farm lacks
//    (detected from the strategy id / name / sequence by keyword):
//      irrigation=false     and strategy is irrigated               -> -25
//      specialtyMarket=false and strategy has a specialty crop      -> -20
//      livestock=false      and strategy relies on grazing/pasture  -> -15 (hay alone: -8, it can be sold)
//      noTill=false         and strategy is no-till / strip-till    -> -10
//    and a small bonus when a limit is a match:
//      livestock=true       and strategy has forage                 -> +5
// 4. fit = clamp(round(base - penalties + bonus), 0, 100).
// 5. Sorted by fit descending; ties keep the input order. Nothing is filtered out, so the current
//    rotation is always present (it is never dropped, only ranked).

import type { Priorities, PriorityKey, ScoreKey, Strategy, StrategyScores } from "@/lib/types";

export const BASELINE_WEIGHT = 1;

export const DEFAULT_PRIORITIES: Priorities = {
  water: 3,
  soil: 3,
  erosion: 3,
  nitrogen: 3,
  forage: 3,
  income: 3,
  limits: { irrigation: false, noTill: true, livestock: false, specialtyMarket: false },
};

export const PENALTY = {
  irrigation: 25,
  specialtyMarket: 20,
  livestockGrazing: 15,
  livestockHay: 8,
  noTill: 10,
} as const;
export const LIVESTOCK_FORAGE_BONUS = 5;

const PRIORITY_TO_SCORE: Record<Exclude<PriorityKey, "forage">, ScoreKey> = {
  water: "water",
  soil: "soil",
  erosion: "erosion",
  nitrogen: "nitrogen",
  income: "market",
};

const RE_IRRIGATED = /irrigat/i;
const RE_GRAZING = /pasture|graz|grass-?fed|silvopast/i;
const RE_HAY = /\bhay\b|alfalfa|forage|silage|baleage/i;
const RE_COVER_FORAGE = /rye|clover|vetch|oats?\b|triticale|ryegrass|cover/i;
const RE_NO_TILL = /no-?till|strip-?till|direct[- ]seed/i;
const RE_SPECIALTY =
  /specialty|vegetable|produce|pumpkin|sweet ?potato|tomato|pepper|melon|berr|hemp|hops|sunflower|tobacco|orchard|market garden/i;

export type StrategyTraits = {
  irrigated: boolean;
  grazing: boolean;
  hay: boolean;
  coverForage: boolean;
  noTill: boolean;
  specialty: boolean;
};

/** Keyword-based traits from id, name and sequence (the contract has no explicit tags). */
export function strategyTraits(s: Pick<Strategy, "id" | "name" | "sequence">): StrategyTraits {
  const text = [s.id, s.name, ...s.sequence].join(" ");
  return {
    irrigated: RE_IRRIGATED.test(text),
    grazing: RE_GRAZING.test(text),
    hay: RE_HAY.test(text),
    coverForage: RE_COVER_FORAGE.test(text),
    noTill: RE_NO_TILL.test(text),
    specialty: RE_SPECIALTY.test(text),
  };
}

export function forageScore(t: StrategyTraits): number {
  if (t.grazing || t.hay) return 100;
  if (t.coverForage) return 60;
  return 20;
}

export type FitAdjustment = { reason: string; points: number };

export type RankedStrategy = Strategy & {
  /** Overall fit 0-100 (integer). */
  fit: number;
  /** Weighted score before limit adjustments, 0-100 (one decimal). */
  baseFit: number;
  /** Limit penalties (negative points) and bonuses (positive points), for "why" UI. */
  adjustments: FitAdjustment[];
  /** Scores actually used (scenario scores when a scenario is active). */
  effectiveScores: StrategyScores;
  /** 1-based rank after sorting. */
  rank: number;
  /** True for the top card ("Best fit for your priorities"). */
  isBestFit: boolean;
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const safe = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? clamp(n, 0, 100) : 0);
const sliderWeight = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? clamp(n, 0, 5) : 0);

function limitAdjustments(t: StrategyTraits, limits: Priorities["limits"]): FitAdjustment[] {
  const out: FitAdjustment[] = [];
  if (!limits.irrigation && t.irrigated) {
    out.push({ reason: "Needs irrigation, which you don't have", points: -PENALTY.irrigation });
  }
  if (!limits.specialtyMarket && t.specialty) {
    out.push({ reason: "Needs a nearby market for specialty crops", points: -PENALTY.specialtyMarket });
  }
  if (!limits.livestock) {
    if (t.grazing) {
      out.push({ reason: "Grazing needs livestock on the farm", points: -PENALTY.livestockGrazing });
    } else if (t.hay) {
      out.push({ reason: "Hay is worth less without your own livestock", points: -PENALTY.livestockHay });
    }
  } else if (t.grazing || t.hay || t.coverForage) {
    out.push({ reason: "Feeds your livestock", points: LIVESTOCK_FORAGE_BONUS });
  }
  if (!limits.noTill && t.noTill) {
    out.push({ reason: "Needs no-till equipment", points: -PENALTY.noTill });
  }
  return out;
}

/**
 * Rank strategies by fit to the F3 priorities and limits.
 * @param scenarioScores optional strategyId -> scores for the active scenario (one field's slice of
 *   data/scenarios.json); strategies missing from it fall back to their own scores.
 * Pure: inputs are not mutated.
 */
export function rankStrategies(
  strategies: readonly Strategy[],
  priorities: Priorities,
  scenarioScores?: Record<string, StrategyScores> | null,
): RankedStrategy[] {
  const sliderKeys: PriorityKey[] = ["water", "soil", "erosion", "nitrogen", "forage", "income"];
  const allZero = sliderKeys.every((k) => sliderWeight(priorities[k]) === 0);
  const weightOf = (k: PriorityKey) => (allZero ? 1 : sliderWeight(priorities[k]));

  const scored = strategies.map((s, index) => {
    const effectiveScores: StrategyScores = { ...s.scores, ...(scenarioScores?.[s.id] ?? {}) };
    const traits = strategyTraits(s);

    let num = 0;
    let den = 0;
    for (const k of sliderKeys) {
      const w = weightOf(k);
      const v = k === "forage" ? forageScore(traits) : safe(effectiveScores[PRIORITY_TO_SCORE[k]]);
      num += w * v;
      den += w;
    }
    num += BASELINE_WEIGHT * safe(effectiveScores.pests) + BASELINE_WEIGHT * safe(effectiveScores.climateFit);
    den += 2 * BASELINE_WEIGHT;

    const baseFit = den > 0 ? num / den : 0;
    const adjustments = limitAdjustments(traits, priorities.limits);
    const delta = adjustments.reduce((sum, a) => sum + a.points, 0);
    const fit = clamp(Math.round(baseFit + delta), 0, 100);

    return { strategy: s, index, fit, baseFit: Math.round(baseFit * 10) / 10, adjustments, effectiveScores };
  });

  scored.sort((a, b) => b.fit - a.fit || a.index - b.index);

  return scored.map((r, i) => ({
    ...r.strategy,
    fit: r.fit,
    baseFit: r.baseFit,
    adjustments: r.adjustments,
    effectiveScores: r.effectiveScores,
    rank: i + 1,
    isBestFit: i === 0,
  }));
}
