// Numbers to words for the two-rotation comparison. Pure: no I/O, no React.
// Every sentence built here comes only from the scores and the season layout passed in;
// nothing is estimated or filled in. Values that are missing or malformed come back as null so
// the view can say "Not enough data" instead of drawing a guess.

import { layoutSeasons, type Region, type SeasonLayout } from "@/components/shared/seasons";
import { intlTag, type Locale } from "@/lib/i18n/locales";
import type { TFunction } from "@/lib/i18n/translate";
import type { ScoreKey, Source } from "@/lib/types";

export type Side = "a" | "b";

/** Which side is better on a row; "same" for a tie; null when a number is missing. */
export type Verdict = Side | "same" | null;

export type Gap = { better: Verdict; by: number };

export type ScoreRowDef = {
  key: ScoreKey;
  /** Row label. */
  label: string;
  /** What a higher score means, in a few plain words. */
  gloss: string;
  /** How the row is named inside a sentence: "12 points better on erosion". */
  noun: string;
};

/** The seven scores in the order used everywhere in Compare. */
const SCORE_KEYS: readonly ScoreKey[] = ["water", "soil", "erosion", "nitrogen", "pests", "climateFit", "market"];

// --- reading values safely -------------------------------------------------------------------

/** A whole number from 0 to 100, or null when the value is missing or not a finite number. */
export function toScore(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.round(Math.min(100, Math.max(0, value)));
}

export function readScore(scores: unknown, key: ScoreKey): number | null {
  if (typeof scores !== "object" || scores === null) return null;
  return toScore((scores as Record<string, unknown>)[key]);
}

/** Non-empty strings only; anything else in the list is dropped. */
export function textList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function isSource(value: unknown): value is Source {
  if (typeof value !== "object" || value === null) return false;
  const s = value as Record<string, unknown>;
  return typeof s.dataset === "string" && typeof s.provider === "string" && typeof s.url === "string";
}

/** The sources named on a rotation's evidence rows. */
export function evidenceSources(evidence: unknown): Source[] {
  if (!Array.isArray(evidence)) return [];
  return evidence
    .map((row: unknown) => (typeof row === "object" && row !== null ? (row as { source?: unknown }).source : null))
    .filter(isSource);
}

export type Adjustment = { reason: string; points: number };

/** Limit penalties and bonuses already counted in a fit, with whole, non-zero points. */
export function fitAdjustments(value: unknown): Adjustment[] {
  if (!Array.isArray(value)) return [];
  const out: Adjustment[] = [];
  for (const item of value as unknown[]) {
    if (typeof item !== "object" || item === null) continue;
    const { reason, points } = item as { reason?: unknown; points?: unknown };
    if (typeof reason !== "string" || !reason.trim()) continue;
    if (typeof points !== "number" || !Number.isFinite(points) || Math.round(points) === 0) continue;
    out.push({ reason: reason.trim(), points: Math.round(points) });
  }
  return out;
}

// --- comparing -------------------------------------------------------------------------------

/**
 * A fit gap smaller than this many points is a close call. This is Exo Crop's own rule of thumb,
 * not a statistical test: the scores are estimates, so a few points either way is noise.
 */
export const CLOSE_CALL_POINTS = 5;

/** Scores and fit: the higher number is better. */
export function higherIsBetter(a: number | null, b: number | null): Gap {
  if (a === null || b === null) return { better: null, by: 0 };
  if (a === b) return { better: "same", by: 0 };
  return { better: a > b ? "a" : "b", by: Math.abs(a - b) };
}

/** Bare months: the lower number is better. Differences are kept to one decimal. */
export function lowerIsBetter(a: number | null, b: number | null): Gap {
  if (a === null || b === null) return { better: null, by: 0 };
  const by = Math.round(Math.abs(a - b) * 10) / 10;
  if (by === 0) return { better: "same", by: 0 };
  return { better: a < b ? "a" : "b", by };
}

export type ScoreRow = ScoreRowDef & { a: number | null; b: number | null } & Gap;

export function scoreRows(aScores: unknown, bScores: unknown, t: TFunction): ScoreRow[] {
  return SCORE_KEYS.map((key) => {
    const a = readScore(aScores, key);
    const b = readScore(bScores, key);
    const def: ScoreRowDef = {
      key,
      label: t(`compare.score.${key}`),
      gloss: t(`compare.two.gloss.${key}`),
      noun: t(`compare.two.noun.${key}`),
    };
    return { ...def, a, b, ...higherIsBetter(a, b) };
  });
}

// --- bare months -----------------------------------------------------------------------------

export type BareMonths = {
  layout: SeasonLayout;
  /** The crop names that were usable. */
  sequence: string[];
  /** Months of bare soil in an average year of the rotation, or null when it cannot be worked out. */
  months: number | null;
  /** Why it is missing, in plain words. */
  why: string | null;
};

/** Bare months per year from the typical planting windows (the same layout the season bars draw). */
export function bareMonths(rawSequence: unknown, region: Region, t: TFunction): BareMonths {
  const sequence = textList(rawSequence);
  const layout = layoutSeasons(sequence, region);
  if (sequence.length === 0) {
    return { layout, sequence, months: null, why: t("compare.two.bare.noCrops") };
  }
  if (layout.unknown.length > 0) {
    return {
      layout,
      sequence,
      months: null,
      why: t("compare.two.bare.noWindow", { crops: listWords(layout.unknown, t) }),
    };
  }
  const months = layout.bareMonthsPerYear;
  if (!Number.isFinite(months) || months < 0 || months > 12) {
    return { layout, sequence, months: null, why: t("compare.two.bare.noLayout") };
  }
  return { layout, sequence, months, why: null };
}

// --- words -----------------------------------------------------------------------------------

/** ["erosion", "soil", "nitrogen"] -> "erosion, soil and nitrogen" ("erosión, suelo e ingresos" in Spanish). */
export function listWords(items: readonly string[], t: TFunction): string {
  if (items.length <= 1) return items[0] ?? "";
  const last = items[items.length - 1];
  // Spanish "y" becomes "e" before a word that starts with "i" or "hi" (but not "hie").
  const and = /^h?i(?!e)/i.test(last) ? t("compare.two.andI") : t("compare.two.and");
  return `${items.slice(0, -1).join(", ")} ${and} ${last}`;
}

/** 1 -> "1 point", 12 -> "12 points". */
export function pointsWord(n: number, t: TFunction): string {
  return t(n === 1 ? "compare.two.point.one" : "compare.two.point.other", { count: n });
}

/** 6 -> "6", 4.5 -> "4.5" ("4,5" in Spanish). */
export function formatMonths(n: number, locale: Locale = "en"): string {
  if (Number.isInteger(n)) return String(n);
  return locale === "en"
    ? n.toFixed(1)
    : n.toLocaleString(intlTag(locale), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function monthWord(n: number, t: TFunction): string {
  return t(n === 1 ? "compare.unit.month" : "compare.unit.months");
}

const COUNT_KEYS = [
  "compare.two.n.0",
  "compare.two.n.1",
  "compare.two.n.2",
  "compare.two.n.3",
  "compare.two.n.4",
  "compare.two.n.5",
  "compare.two.n.6",
  "compare.two.n.7",
] as const;
export function countWord(n: number, t: TFunction): string {
  const key = COUNT_KEYS[n];
  return key ? t(key) : String(n);
}

// --- the one-sentence summary ----------------------------------------------------------------

export type SummaryClause = {
  side: Side;
  /** What follows the rotation's name: "is stronger on erosion and soil". */
  text: string;
};

export type Summary =
  /** No row has a score on both sides. */
  | { kind: "none" }
  /** Every row that could be compared is a tie. */
  | { kind: "same"; compared: number }
  /** Stronger side first. */
  | { kind: "split"; compared: number; clauses: [SummaryClause, SummaryClause] };

/**
 * When a side's largest lead is this many points or fewer, the sentence gives the points
 * ("is 1 point ahead on income") instead of calling the side "stronger".
 */
const SLIM_LEAD = 2;

function clauseFor(wins: readonly ScoreRow[], compared: number, t: TFunction): string {
  if (wins.length === 0) return t("compare.two.clause.none");
  // Largest lead first; ties keep the fixed row order (Array.prototype.sort is stable).
  const ranked = [...wins].sort((x, y) => y.by - x.by);
  const share =
    ranked.length === compared
      ? compared === 1
        ? t("compare.two.share.one")
        : t("compare.two.share.all", { count: countWord(compared, t) })
      : t("compare.two.share.some", { n: countWord(ranked.length, t), count: countWord(compared, t) });

  const largest = ranked[0].by;
  if (largest <= SLIM_LEAD) {
    const size = ranked.every((r) => r.by === largest)
      ? pointsWord(largest, t)
      : t("compare.two.clause.upTo", { points: pointsWord(largest, t) });
    return t("compare.two.clause.ahead", {
      size,
      what: ranked.length <= 3 ? listWords(ranked.map((r) => r.noun), t) : share,
    });
  }
  if (ranked.length === 1 && ranked[0].key === "market") return t("compare.two.clause.higherIncome");
  if (ranked.length <= 3) return t("compare.two.clause.stronger", { what: listWords(ranked.map((r) => r.noun), t) });
  return t("compare.two.clause.strongerMost", {
    share,
    list: listWords(ranked.slice(0, 3).map((r) => r.noun), t),
  });
}

/** "X is stronger on erosion and soil; Y scores higher on income." as data, built only from the rows. */
export function summarize(rows: readonly ScoreRow[], t: TFunction): Summary {
  const comparable = rows.filter((r) => r.better !== null);
  if (comparable.length === 0) return { kind: "none" };
  const winsA = comparable.filter((r) => r.better === "a");
  const winsB = comparable.filter((r) => r.better === "b");
  if (winsA.length === 0 && winsB.length === 0) return { kind: "same", compared: comparable.length };

  const total = (wins: readonly ScoreRow[]) => wins.reduce((sum, r) => sum + r.by, 0);
  const aFirst =
    winsA.length !== winsB.length ? winsA.length > winsB.length : total(winsA) >= total(winsB);
  const clauseA: SummaryClause = { side: "a", text: clauseFor(winsA, comparable.length, t) };
  const clauseB: SummaryClause = { side: "b", text: clauseFor(winsB, comparable.length, t) };
  return { kind: "split", compared: comparable.length, clauses: aFirst ? [clauseA, clauseB] : [clauseB, clauseA] };
}
