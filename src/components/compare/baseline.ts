// What changes against "What you grow now": bare months and the seven scores, for the block on
// every alternative card. Pure; every number comes from the scores and the season layout passed in
// (the scores are the effective ones, so an active what-if is followed), nothing is estimated.

import { SCORE_ROWS } from "@/components/compare/compareState";
import { formatMonths } from "@/components/compare/two/diff";
import type { Locale } from "@/lib/i18n/locales";
import type { TFunction } from "@/lib/i18n/translate";
import type { ScoreKey, StrategyScores } from "@/lib/types";

/** "What you grow now", as the other cards are compared with it. */
export type RotationBaseline = {
  /** Its scores (the scenario's scores while a what-if is active). */
  scores: StrategyScores;
  /** Its bare months a year, from the same season layout the cards use; null when crops are unplaced. */
  bareMonths: number | null;
  /** Months the satellite saw bare on this field (the field story's finding); null when not on file. */
  satelliteBare: number | null;
};

/** A score moving by this many points or fewer counts as the same. */
const SAME_WITHIN = 2;
/** How many of the largest gains are listed. */
const GAINS_SHOWN = 3;

export type ScoreChange = { key: ScoreKey; was: number; now: number; delta: number };

export type ScoreChanges = {
  /** The largest gains first, at most GAINS_SHOWN. */
  gains: ScoreChange[];
  /** The one largest loss, or null when no score fell by more than SAME_WITHIN points. */
  loss: ScoreChange | null;
  /** True when scores could be compared and every one is within SAME_WITHIN points. */
  aboutTheSame: boolean;
};

const whole = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(100, Math.max(0, v))) : null;

export function scoreChanges(scores: StrategyScores, base: StrategyScores): ScoreChanges {
  const rows: ScoreChange[] = [];
  for (const row of SCORE_ROWS) {
    const now = whole(scores[row.key]);
    const was = whole(base[row.key]);
    if (now === null || was === null) continue;
    rows.push({ key: row.key, was, now, delta: now - was });
  }
  // Array.prototype.sort is stable, so equal changes keep the fixed row order.
  const gains = rows
    .filter((r) => r.delta > SAME_WITHIN)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, GAINS_SHOWN);
  const loss = rows.filter((r) => r.delta < -SAME_WITHIN).sort((a, b) => a.delta - b.delta)[0] ?? null;
  return {
    gains,
    loss,
    aboutTheSame: rows.length > 0 && rows.every((r) => Math.abs(r.delta) <= SAME_WITHIN),
  };
}

export type BareChange = { was: string; now: string; delta: string; better: boolean | null };

/** Bare months now against this rotation, as printed ("7", "0.8", "−6.2"). Null when either is unknown. */
export function bareChange(was: number | null, now: number | null, locale: Locale = "en"): BareChange | null {
  if (was === null || now === null) return null;
  const diff = Math.round((now - was) * 10) / 10;
  return {
    was: formatMonths(was, locale),
    now: formatMonths(now, locale),
    delta: diff === 0 ? "" : `${diff > 0 ? "+" : "−"}${formatMonths(Math.abs(diff), locale)}`,
    better: diff === 0 ? null : diff < 0,
  };
}

/** "1 sourced fact", "3 unknowns": a count with its noun, in the page language. */
export function countText(t: TFunction, n: number, kind: "fact" | "unknown" | "check"): string {
  return t(n === 1 ? `compare.count.${kind}.one` : `compare.count.${kind}.other`, { count: n });
}
