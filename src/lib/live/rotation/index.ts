// The rotation side of Exo Crop for any region: candidate rotations, the seven scores, the nine climate
// scenarios, and the helpers the live-analysis code needs around them. Pure, no I/O, no new dependencies.

import type { Region } from "../../regions";
import type { StrategyScores, Strategy } from "../../types";
import { regionWindows } from "../../../components/shared/seasons";
import { candidatesFor } from "./catalog";
import type { FieldMetrics } from "./metrics";
import { buildScenarios, buildStrategies } from "./scoring";

export { assumedHistory, detectRotation, type HistoryEntry } from "./detect";
export { coverMonthsForRotation } from "./cover";
export { candidatesFor, type Candidate } from "./catalog";
export { REGION_DEFAULTS, resolveMetrics, type FieldMetrics } from "./metrics";
export { buildScenarios, buildStrategies, SCENARIO_KEYS, SCORE_KEYS } from "./scoring";
export { ASSUMED, CONTACT } from "./assumed";

/**
 * The cards and the scenario scores for one field. `current` is the rotation the field follows now
 * ({ label, sequence } from `detectRotation` or `assumedHistory`); an empty sequence is treated as the
 * region's typical rotation and said so in the cards.
 */
export function buildRotationAnalysis(args: {
  metrics: FieldMetrics;
  current: { label: string; sequence: string[] };
}): { strategies: Strategy[]; scenarios: Record<string, Record<string, StrategyScores>> } {
  const { metrics, current } = args;
  const candidates = candidatesFor(metrics.region, current);
  return {
    strategies: buildStrategies(metrics, current, candidates),
    scenarios: buildScenarios(metrics, current, candidates),
  };
}

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const NAMES: Record<string, string> = { dcsoy: "double-crop soybean", cover: "cover crop" };

/** A layout position (0 = 1 January, 4.5 = mid May, past 12 wraps) as "MM-DD". */
function monthDay(t: number): string {
  const wrapped = ((t % 12) + 12) % 12;
  const month = Math.min(11, Math.floor(wrapped + 1e-9));
  const day = Math.min(MONTH_DAYS[month], 1 + Math.floor((wrapped - month) * MONTH_DAYS[month]));
  return `${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Typical planting windows for the region's main field crops and covers, as "MM-DD" dates, moved by
 * `shift` months. Rounded from USDA NASS Handbook 628 for the US regions and hand-set for the others
 * (see src/components/shared/seasons.ts): typical, not the dates for one field.
 */
export function plantingWindows(region: Region, shift: number): { crop: string; plantFrom: string; plantBy: string }[] {
  return regionWindows(region, shift).map((w) => ({
    crop: NAMES[w.crop] ?? w.crop,
    plantFrom: monthDay(w.plantFrom),
    plantBy: monthDay(w.plantBy),
  }));
}
