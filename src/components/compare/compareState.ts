// Compare view state: the six priority weights (0 to 5) and the limit switches, how they map onto
// rankStrategies, where they are kept (sessionStorage, per field), and the plain "why it moved"
// sentences. Pure helpers plus a tiny external store; safe to import from client components.
//
// Every priority is one 0 to 5 weight, the same scale rankStrategies reads. All six at 3 is the
// balanced start (every priority counts the same). A choice saved by the earlier chip version
// ({ chips: [...] }) is read as 5 for a picked chip and 1 for the rest, which ranks the same.

import { scoreWord } from "@/components/shared/format";
import { DEFAULT_PRIORITIES, forageScore, strategyTraits, type RankedStrategy } from "@/lib/ranking";
import type { Locale } from "@/lib/i18n/locales";
import { makeT, type MessageKey, type TFunction } from "@/lib/i18n/translate";
import type { LimitKey, Priorities, PriorityKey, ScoreKey } from "@/lib/types";

/** The top of every priority scale (rankStrategies clamps to 0 to 5). */
export const MAX_WEIGHT = 5;
/** Where every priority starts: all six equal, so no priority is favoured. */
export const BALANCED_WEIGHT = 3;

const WEIGHT_KEYS = [
  "compare.weight.0",
  "compare.weight.1",
  "compare.weight.2",
  "compare.weight.3",
  "compare.weight.4",
  "compare.weight.5",
] as const;

/** One word for each weight, shown beside its slider. */
export function weightWord(t: TFunction, weight: number): string {
  const key = WEIGHT_KEYS[weight];
  return key ? t(key) : "";
}

export type ChipDef = { key: PriorityKey; score: ScoreKey | null };

export const CHIPS: ChipDef[] = [
  { key: "water", score: "water" },
  { key: "soil", score: "soil" },
  { key: "erosion", score: "erosion" },
  { key: "nitrogen", score: "nitrogen" },
  { key: "forage", score: null },
  { key: "income", score: "market" },
];

/** A priority's name ("Save water"). */
export const chipLabel = (t: TFunction, key: PriorityKey): string => t(`compare.chip.${key}`);

export const LIMITS: { key: LimitKey }[] = [
  { key: "irrigation" },
  { key: "noTill" },
  { key: "livestock" },
  { key: "specialtyMarket" },
];

/** A farm switch's label ("I can irrigate"). */
export const limitLabel = (t: TFunction, key: LimitKey): string => t(`compare.limit.${key}`);

/** Short names for the farm switches, for the one-row summary of a closed panel. */
export const limitShort = (t: TFunction, key: LimitKey): string => t(`compare.limitShort.${key}`);

/** "you can irrigate" / "you can't irrigate". */
export function limitSaid(t: TFunction, key: LimitKey, on: boolean): string {
  return t(`compare.said.${key}.${on ? "on" : "off"}`);
}

/** Score bars, in this fixed order on every card. */
export const SCORE_ROWS: { key: ScoreKey }[] = [
  { key: "water" },
  { key: "soil" },
  { key: "erosion" },
  { key: "nitrogen" },
  { key: "pests" },
  { key: "climateFit" },
  { key: "market" },
];

/** A score's name ("Climate fit"). */
export const scoreLabel = (t: TFunction, key: ScoreKey): string => t(`compare.score.${key}`);

/** The English reasons ranking.ts gives a fit adjustment, and the message that says each one. */
const ADJUSTMENT_KEYS: Record<string, MessageKey> = {
  "Needs irrigation, which you don't have": "compare.adj.irrigation",
  "Needs a nearby market for specialty crops": "compare.adj.specialty",
  "Grazing needs livestock on the farm": "compare.adj.grazing",
  "Hay is worth less without your own livestock": "compare.adj.hay",
  "Feeds your livestock": "compare.adj.feeds",
  "Needs no-till equipment": "compare.adj.noTill",
};

/** A fit adjustment's reason in the page language; a reason it does not know is shown as it came. */
export function adjustmentReason(reason: string, t: TFunction): string {
  const key = ADJUSTMENT_KEYS[reason];
  return key ? t(key) : reason;
}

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

/** The sessionStorage keys of every field's choices start with this (the owner key below does not). */
const CHOICES_PREFIX = storageKey("");

/** Forgets every field's choices (memory and sessionStorage) and tells the controls. Event or effect only. */
export function clearAllChoices(): void {
  memory.clear();
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const key = window.sessionStorage.key(i);
      if (key !== null && key.startsWith(CHOICES_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => window.sessionStorage.removeItem(key));
  } catch {
    // Storage blocked: the in-memory copy is already gone.
  }
  listeners.forEach((l) => l());
}

// Who the stored choices belong to (the signed-in grower's id), so another account never starts from them.
const OWNER_KEY = "exo-crop:compare-owner";
let ownerMemory: string | null = null;

export function readChoicesOwner(): string | null {
  if (ownerMemory !== null) return ownerMemory;
  try {
    return window.sessionStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
}

export function writeChoicesOwner(id: string): void {
  ownerMemory = id;
  try {
    window.sessionStorage.setItem(OWNER_KEY, id);
  } catch {
    // Storage blocked: the in-memory copy still holds the owner for this visit.
  }
}

// ---------------------------------------------------------------------------
// Why it moved

export type Change =
  | { type: "weight"; key: PriorityKey; from: number; to: number }
  | { type: "limit"; key: LimitKey; on: boolean }
  | { type: "reset" };

function forageWords(s: RankedStrategy, t: TFunction): string {
  const f = forageScore(strategyTraits(s));
  if (f >= 100) return t("compare.reason.hay");
  if (f >= 60) return t("compare.reason.cover");
  return t("compare.reason.noForage");
}

function scorePhrase(s: RankedStrategy, chip: ChipDef, t: TFunction, locale: Locale): string {
  if (!chip.score) return forageWords(s, t);
  const n = Math.round(s.effectiveScores[chip.score]);
  return t("compare.reason.score", { word: scoreWord(n, locale), topic: t(`compare.topic.${chip.key}`), n });
}

const sumPoints = (s: RankedStrategy) => s.adjustments.reduce((sum, a) => sum + a.points, 0);

/** Points the way the card prints them ("-25", "+5"). */
const pointsText = (n: number) => `${n > 0 ? "+" : ""}${n}`;

function reasonFor(
  before: RankedStrategy,
  after: RankedStrategy,
  change: Change,
  beforeAll: RankedStrategy[],
  afterAll: RankedStrategy[],
  locale: Locale,
): string {
  const t = makeT(locale);
  const up = after.rank < before.rank;
  const lead = t(up ? "compare.move.up" : "compare.move.down");
  const others = afterAll.filter((x) => x.id !== after.id);

  if (change.type === "reset") return t("compare.move.reset", { lead });

  if (change.type === "weight") {
    const chip = CHIPS.find((c) => c.key === change.key)!;
    const name = chipLabel(t, chip.key);
    if (change.to < change.from) {
      const counts = t(change.to === 0 ? "compare.move.noLonger" : "compare.move.countsLess");
      return t("compare.move.lessCounts", { lead, chip: name, counts, phrase: scorePhrase(after, chip, t, locale) });
    }
    if (up) return t("compare.move.raisedUp", { lead, chip: name, phrase: scorePhrase(after, chip, t, locale) });
    // Moved down: only say another rotation does better when one really does on what was raised.
    const score = chip.score;
    const mine = forageScore(strategyTraits(after));
    const better =
      score !== null
        ? others.some((o) => o.effectiveScores[score] > after.effectiveScores[score])
        : others.some((o) => forageScore(strategyTraits(o)) > mine);
    if (!better) return t("compare.move.raisedNoBetter", { lead, chip: name });
    return score !== null
      ? t("compare.move.raisedScore", {
          lead,
          chip: name,
          topic: t(`compare.topic.${chip.key}`),
          phrase: scorePhrase(after, chip, t, locale),
        })
      : t("compare.move.raisedForage", { lead, chip: name, forage: forageWords(after, t) });
  }

  // A limit switch: quote an adjustment only when it points the same way as the move.
  const said = limitSaid(t, change.key, change.on);
  const added = after.adjustments.filter((a) => !before.adjustments.some((b) => b.reason === a.reason));
  const removed = before.adjustments.filter((b) => !after.adjustments.some((a) => a.reason === b.reason));
  if (up) {
    const gained = added.find((a) => a.points > 0);
    if (gained) {
      return t("compare.move.limitAdded", {
        lead,
        said,
        reason: adjustmentReason(gained.reason, t),
        points: pointsText(gained.points),
      });
    }
    const freed = removed.find((b) => b.points < 0);
    if (freed) {
      return t("compare.move.limitFreed", { lead, said, reason: adjustmentReason(freed.reason, t).toLowerCase() });
    }
  } else {
    const lost = added.find((a) => a.points < 0);
    if (lost) {
      return t("compare.move.limitAdded", {
        lead,
        said,
        reason: adjustmentReason(lost.reason, t),
        points: pointsText(lost.points),
      });
    }
    const dropped = removed.find((b) => b.points > 0);
    if (dropped) {
      return t("compare.move.limitDropped", { lead, said, reason: adjustmentReason(dropped.reason, t).toLowerCase() });
    }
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
  if (mover) return t(up ? "compare.move.moverUp" : "compare.move.moverDown", { lead, said, name: mover.name });
  return t(up ? "compare.move.otherUp" : "compare.move.otherDown", { lead, said });
}

/** One sentence for every rotation whose place changed. */
export function moveReasons(
  before: RankedStrategy[],
  after: RankedStrategy[],
  change: Change,
  locale: Locale = "en",
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const a of after) {
    const b = before.find((x) => x.id === a.id);
    if (!b || b.rank === a.rank) continue;
    out[a.id] = reasonFor(b, a, change, before, after, locale);
  }
  return out;
}

/** The short line under the controls, also read out by screen readers. */
export function changeSummary(
  before: RankedStrategy[],
  after: RankedStrategy[],
  change: Change,
  locale: Locale = "en",
): string {
  const t = makeT(locale);
  const top = after[0];
  let what: string;
  if (change.type === "reset") what = t("compare.summary.reset");
  else if (change.type === "weight") {
    const chip = CHIPS.find((c) => c.key === change.key)!;
    const name = chipLabel(t, chip.key);
    what =
      change.to === 0
        ? t("compare.summary.zero", { chip: name })
        : t("compare.summary.weight", { chip: name, to: change.to, max: MAX_WEIGHT, from: change.from });
  } else what = t("compare.summary.limit", { said: limitSaid(t, change.key, change.on) });
  const moved = after.some((a) => before.find((b) => b.id === a.id)?.rank !== a.rank);
  const fitsChanged = after.some((a) => before.find((b) => b.id === a.id)?.fit !== a.fit);
  if (!top) return what;
  if (moved) return t("compare.summary.moved", { what, name: top.name, fit: top.fit });
  return fitsChanged ? t("compare.summary.sameOrder", { what }) : t("compare.summary.none", { what });
}
