// Compare view state: the six priority weights (0 to 5) and the limit switches, how they map onto
// rankStrategies, where they are kept (sessionStorage, per field), and the plain "why it moved"
// sentences. Pure helpers plus a tiny external store; safe to import from client components.
//
// Every priority is one 0 to 5 weight, the same scale rankStrategies reads. All six at 3 is the
// balanced start (every priority counts the same). A choice saved by the earlier chip version
// ({ chips: [...] }) is read as 5 for a picked chip and 1 for the rest, which ranks the same.

import { scoreWord } from "@/components/shared/format";
import { DEFAULT_PRIORITIES, forageScore, strategyTraits, type RankedStrategy } from "@/lib/ranking";
import type { LimitKey, Priorities, PriorityKey, ScoreKey } from "@/lib/types";

/** The top of every priority scale (rankStrategies clamps to 0 to 5). */
export const MAX_WEIGHT = 5;
/** Where every priority starts: all six equal, so no priority is favoured. */
export const BALANCED_WEIGHT = 3;

/** One word for each weight, shown beside its slider. */
export const WEIGHT_WORD: readonly string[] = ["Ignore", "A little", "Some", "Balanced", "A lot", "Most"];

export type ChipDef = { key: PriorityKey; label: string; score: ScoreKey | null; topic: string };

export const CHIPS: ChipDef[] = [
  { key: "water", label: "Save water", score: "water", topic: "water" },
  { key: "soil", label: "Build soil", score: "soil", topic: "soil" },
  { key: "erosion", label: "Stop erosion", score: "erosion", topic: "erosion" },
  { key: "nitrogen", label: "Add nitrogen", score: "nitrogen", topic: "nitrogen" },
  { key: "forage", label: "Feed livestock", score: null, topic: "forage" },
  { key: "income", label: "Earn more", score: "market", topic: "income" },
];

export const LIMITS: { key: LimitKey; label: string }[] = [
  { key: "irrigation", label: "I can irrigate" },
  { key: "noTill", label: "I have no-till equipment" },
  { key: "livestock", label: "I keep livestock" },
  { key: "specialtyMarket", label: "I can sell specialty crops" },
];

/** Score bars, in this fixed order on every card. */
export const SCORE_ROWS: { key: ScoreKey; label: string }[] = [
  { key: "water", label: "Water" },
  { key: "soil", label: "Soil" },
  { key: "erosion", label: "Erosion" },
  { key: "nitrogen", label: "Nitrogen" },
  { key: "pests", label: "Pests" },
  { key: "climateFit", label: "Climate fit" },
  { key: "market", label: "Income" },
];

export type Choices = { weights: Record<PriorityKey, number>; limits: Record<LimitKey, boolean> };

export const DEFAULT_CHOICES: Choices = {
  weights: {
    water: DEFAULT_PRIORITIES.water,
    soil: DEFAULT_PRIORITIES.soil,
    erosion: DEFAULT_PRIORITIES.erosion,
    nitrogen: DEFAULT_PRIORITIES.nitrogen,
    forage: DEFAULT_PRIORITIES.forage,
    income: DEFAULT_PRIORITIES.income,
  },
  limits: { ...DEFAULT_PRIORITIES.limits },
};

export function toPriorities(choices: Choices): Priorities {
  return { ...choices.weights, limits: { ...choices.limits } };
}

export function isDefaultChoices(c: Choices): boolean {
  return (
    CHIPS.every((chip) => c.weights[chip.key] === DEFAULT_CHOICES.weights[chip.key]) &&
    LIMITS.every((l) => c.limits[l.key] === DEFAULT_CHOICES.limits[l.key])
  );
}

/** A whole number from 0 to MAX_WEIGHT, or null when the value is not a number. */
function toWeight(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(MAX_WEIGHT, Math.max(0, Math.round(value)));
}

/** Validates whatever is in storage; anything unexpected falls back to the defaults. */
export function parseChoices(raw: string | null): Choices {
  if (!raw) return DEFAULT_CHOICES;
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== "object") return DEFAULT_CHOICES;
    const o = v as { weights?: unknown; chips?: unknown; limits?: unknown };

    const weights = { ...DEFAULT_CHOICES.weights };
    if (o.weights && typeof o.weights === "object") {
      for (const chip of CHIPS) {
        const w = toWeight((o.weights as Record<string, unknown>)[chip.key]);
        if (w !== null) weights[chip.key] = w;
      }
    } else if (Array.isArray(o.chips) && o.chips.length > 0) {
      // The chip version: a picked chip counted 5 times, the rest once.
      for (const chip of CHIPS) weights[chip.key] = (o.chips as unknown[]).includes(chip.key) ? MAX_WEIGHT : 1;
    }

    const limits = { ...DEFAULT_CHOICES.limits };
    if (o.limits && typeof o.limits === "object") {
      for (const l of LIMITS) {
        const val = (o.limits as Record<string, unknown>)[l.key];
        if (typeof val === "boolean") limits[l.key] = val;
      }
    }
    return { weights, limits };
  } catch {
    return DEFAULT_CHOICES;
  }
}

// ---------------------------------------------------------------------------
// Per-field store over sessionStorage, read through useSyncExternalStore so nothing touches
// storage during the server render or the first client render. An in-memory copy keeps the
// controls working when storage is blocked (private windows, previews).

const memory = new Map<string, string>();
const listeners = new Set<() => void>();

export const storageKey = (fieldId: string) => `exo-crop:compare:${fieldId}`;

export function subscribeChoices(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function readChoicesRaw(fieldId: string): string | null {
  const key = storageKey(fieldId);
  const mem = memory.get(key);
  if (mem !== undefined) return mem;
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeChoices(fieldId: string, choices: Choices): void {
  const key = storageKey(fieldId);
  const raw = JSON.stringify(choices);
  memory.set(key, raw);
  try {
    window.sessionStorage.setItem(key, raw);
  } catch {
    // Storage blocked: the in-memory copy still holds the choice for this visit.
  }
  listeners.forEach((l) => l());
}

// ---------------------------------------------------------------------------
// Why it moved

export type Change =
  | { type: "weight"; key: PriorityKey; from: number; to: number }
  | { type: "limit"; key: LimitKey; on: boolean }
  | { type: "reset" };

function forageWords(s: RankedStrategy): string {
  const f = forageScore(strategyTraits(s));
  if (f >= 100) return "grows hay or pasture";
  if (f >= 60) return "has a cover crop livestock can graze";
  return "grows no forage";
}

function scorePhrase(s: RankedStrategy, chip: ChipDef): string {
  if (!chip.score) return forageWords(s);
  const n = Math.round(s.effectiveScores[chip.score]);
  return `scores ${scoreWord(n)} on ${chip.topic} (${n})`;
}

const LIMIT_SAID: Record<LimitKey, [on: string, off: string]> = {
  irrigation: ["you can irrigate", "you can't irrigate"],
  noTill: ["you have no-till equipment", "you don't have no-till equipment"],
  livestock: ["you keep livestock", "you don't keep livestock"],
  specialtyMarket: ["you can sell specialty crops", "you can't sell specialty crops"],
};

const sumPoints = (s: RankedStrategy) => s.adjustments.reduce((sum, a) => sum + a.points, 0);

/** Points the way the card prints them ("-25", "+5"). */
const pointsText = (n: number) => `${n > 0 ? "+" : ""}${n}`;

function reasonFor(
  before: RankedStrategy,
  after: RankedStrategy,
  change: Change,
  beforeAll: RankedStrategy[],
  afterAll: RankedStrategy[],
): string {
  const up = after.rank < before.rank;
  const lead = up ? "Moved up" : "Moved down";
  const others = afterAll.filter((x) => x.id !== after.id);

  if (change.type === "reset") return `${lead}: your choices are back to balanced, so every priority counts the same.`;

  if (change.type === "weight") {
    const chip = CHIPS.find((c) => c.key === change.key)!;
    if (change.to < change.from) {
      const counts = change.to === 0 ? "no longer counts" : "counts less now";
      return `${lead}: ${chip.label} ${counts}, and this rotation ${scorePhrase(after, chip)}.`;
    }
    if (up) return `${lead}: you raised ${chip.label}, and this rotation ${scorePhrase(after, chip)}.`;
    // Moved down: only say another rotation does better when one really does on what was raised.
    const score = chip.score;
    const mine = forageScore(strategyTraits(after));
    const better =
      score !== null
        ? others.some((o) => o.effectiveScores[score] > after.effectiveScores[score])
        : others.some((o) => forageScore(strategyTraits(o)) > mine);
    if (!better) return `${lead}: you raised ${chip.label}, and other rotations gained more from it.`;
    return score !== null
      ? `${lead}: you raised ${chip.label}, and other rotations score higher on ${chip.topic}; this one ${scorePhrase(after, chip)}.`
      : `${lead}: you raised ${chip.label}, and other rotations feed livestock better; this one ${forageWords(after)}.`;
  }

  // A limit switch: quote an adjustment only when it points the same way as the move.
  const said = LIMIT_SAID[change.key][change.on ? 0 : 1];
  const added = after.adjustments.filter((a) => !before.adjustments.some((b) => b.reason === a.reason));
  const removed = before.adjustments.filter((b) => !after.adjustments.some((a) => a.reason === b.reason));
  if (up) {
    const gained = added.find((a) => a.points > 0);
    if (gained) return `${lead}: ${said}. ${gained.reason} (${pointsText(gained.points)} points).`;
    const freed = removed.find((b) => b.points < 0);
    if (freed) return `${lead}: ${said}, so "${freed.reason.toLowerCase()}" no longer takes points off.`;
  } else {
    const lost = added.find((a) => a.points < 0);
    if (lost) return `${lead}: ${said}. ${lost.reason} (${pointsText(lost.points)} points).`;
    const dropped = removed.find((b) => b.points > 0);
    if (dropped) return `${lead}: ${said}, so "${dropped.reason.toLowerCase()}" no longer adds points.`;
  }
  // This rotation's own points do not explain the move, so it came from a rotation that passed it
  // (or one it passed): name that one when its points moved the right way.
  const rankBefore = (x: RankedStrategy) => beforeAll.find((b) => b.id === x.id)?.rank ?? x.rank;
  const delta = (x: RankedStrategy) => {
    const b = beforeAll.find((y) => y.id === x.id);
    return b ? sumPoints(x) - sumPoints(b) : 0;
  };
  const mover = up
    ? others.find((x) => x.rank > after.rank && rankBefore(x) < before.rank && delta(x) < 0)
    : others.find((x) => x.rank < after.rank && rankBefore(x) > before.rank && delta(x) > 0);
  if (mover) {
    return up
      ? `${lead}: ${said}, and ${mover.name} lost points for it.`
      : `${lead}: ${said}, and ${mover.name} gained points from it.`;
  }
  return up
    ? `${lead}: ${said}, and another rotation lost points for it.`
    : `${lead}: ${said}, and another rotation gained points from it.`;
}

/** One sentence for every rotation whose place changed. */
export function moveReasons(before: RankedStrategy[], after: RankedStrategy[], change: Change): Record<string, string> {
  const out: Record<string, string> = {};
  for (const a of after) {
    const b = before.find((x) => x.id === a.id);
    if (!b || b.rank === a.rank) continue;
    out[a.id] = reasonFor(b, a, change, before, after);
  }
  return out;
}

/** The short line under the controls, also read out by screen readers. */
export function changeSummary(before: RankedStrategy[], after: RankedStrategy[], change: Change): string {
  const top = after[0];
  let what: string;
  if (change.type === "reset") what = "Back to balanced priorities.";
  else if (change.type === "weight") {
    const chip = CHIPS.find((c) => c.key === change.key)!;
    what =
      change.to === 0
        ? `${chip.label} no longer counts.`
        : `${chip.label} is now ${change.to} out of ${MAX_WEIGHT} (was ${change.from}).`;
  } else what = `Noted: ${LIMIT_SAID[change.key][change.on ? 0 : 1]}.`;
  const moved = after.some((a) => before.find((b) => b.id === a.id)?.rank !== a.rank);
  const fitsChanged = after.some((a) => before.find((b) => b.id === a.id)?.fit !== a.fit);
  if (!top) return what;
  if (moved) return `${what} The order changed. Best fit for you is now ${top.name} (fit ${top.fit} out of 100).`;
  return fitsChanged
    ? `${what} The order stays the same; the fit numbers are updated.`
    : `${what} None of these rotations are affected, so nothing changes.`;
}
