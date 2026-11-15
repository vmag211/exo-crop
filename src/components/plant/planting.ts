// Reads the `planting` block of a field file for the When to plant view. Pure, no I/O.
// The block is typed, but the pipeline may still write something unexpected, so every value is
// checked before it is drawn. Nothing here makes a number up: it only filters and counts.

import type { Planting, PlantingDay, RiskLevel, SavedAnswer, Strategy } from "@/lib/types";

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const LEVELS: readonly string[] = ["low", "medium", "high"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

export function isPlantingDay(value: unknown): value is PlantingDay {
  if (!isRecord(value)) return false;
  return (
    typeof value.date === "string" &&
    ISO_DAY.test(value.date) &&
    isNumber(value.risk) &&
    value.risk >= 0 &&
    value.risk <= 1 &&
    typeof value.level === "string" &&
    LEVELS.includes(value.level) &&
    Array.isArray(value.reasons) &&
    value.reasons.every((r) => typeof r === "string")
  );
}

function isBucket(value: unknown): value is Planting["bucket"] {
  if (!isRecord(value)) return false;
  return (
    isNumber(value.currentPct) &&
    isNumber(value.plantLinePct) &&
    isNumber(value.forecastMm) &&
    isNumber(value.capacityMm) &&
    value.capacityMm > 0
  );
}

export type PlantingRead = {
  /** The one crop this field has a planting forecast for ("" when the block is missing). */
  crop: string;
  /** Valid days, in date order. */
  days: PlantingDay[];
  /** Entries of planting.days that did not have the expected shape and were left out. */
  dropped: number;
  /** The day named by planting.bestDate, when it is one of the valid days. */
  best: PlantingDay | null;
  /** The raw bestDate string, for the message when it is not one of the days. */
  bestDate: string;
  /** True when no other day has a lower risk than the best day (checked, not assumed). */
  bestIsLowest: boolean;
  counts: Record<RiskLevel, number>;
  bucket: Planting["bucket"] | null;
  modelNote: string;
};

export function readPlanting(planting: unknown): PlantingRead {
  const block = isRecord(planting) ? planting : {};
  const rawDays = Array.isArray(block.days) ? block.days : [];
  const days = rawDays.filter(isPlantingDay).sort((a, b) => a.date.localeCompare(b.date));
  const bestDate = typeof block.bestDate === "string" ? block.bestDate : "";
  const best = days.find((d) => d.date === bestDate) ?? null;
  const counts: Record<RiskLevel, number> = { low: 0, medium: 0, high: 0 };
  for (const d of days) counts[d.level] += 1;

  return {
    crop: typeof block.crop === "string" ? block.crop.trim() : "",
    days,
    dropped: rawDays.length - days.length,
    best,
    bestDate,
    bestIsLowest: best !== null && days.every((d) => d.risk >= best.risk),
    counts,
    bucket: isBucket(block.bucket) ? block.bucket : null,
    modelNote: typeof block.modelNote === "string" ? block.modelNote.trim() : "",
  };
}

/** 0.38 -> 38 (shown as "38%"). */
export function riskPercent(risk: number): number {
  return Math.round(risk * 100);
}

/** A non-breaking space, so a figure never splits from its unit across lines. */
export const NBSP = String.fromCharCode(160);

/** "2026-11-15" -> "Nov 15" (for ranges, where the weekday would only add commas). */
export function shortDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/**
 * "38%". No space before the sign: figures are set in the mono face, where even a non-breaking
 * space is a full letter wide and "38 %" reads as two separate things.
 */
export function percentLabel(value: number): string {
  return `${value}%`;
}

export function sameCrop(a: string | null | undefined, b: string | null | undefined): boolean {
  return !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * The crops the selector offers: the forecast crop first, then every crop named in this field's
 * strategies, in the order they first appear.
 */
export function fieldCrops(strategies: readonly Strategy[] | undefined, forecastCrop: string): string[] {
  const out: string[] = [];
  const add = (name: unknown) => {
    if (typeof name !== "string") return;
    const clean = name.trim();
    if (clean && !out.some((c) => sameCrop(c, clean))) out.push(clean);
  };
  add(forecastCrop);
  for (const strategy of Array.isArray(strategies) ? strategies : []) {
    for (const name of Array.isArray(strategy?.sequence) ? strategy.sequence : []) add(name);
  }
  return out;
}

// "In 6 of 24 past years around this date, a 10-day dry spell followed", "Past seasons like this
// one had a 1-in-3 chance ...": the reason strings that count past seasons, as the data wrote them.
const PAST_SEASONS = /\bpast\s+(\w+\s+)?(years?|seasons?|starts)\b|\b\d+\s+(of|in)\s+\d+\b|\b\d+-in-\d+\b/i;

/** The reasons of one day that speak about past seasons. Quoted as written, never rephrased. */
export function pastSeasonReasons(day: PlantingDay): string[] {
  return day.reasons.filter((r) => PAST_SEASONS.test(r));
}

/**
 * The field's saved answer about sowing this crop, if it has one ("When should I sow wheat?").
 * The planting block names no datasets of its own, so this answer's sources are the ones the
 * field data gives for its planting advice.
 */
export function plantingAnswer(answers: readonly SavedAnswer[] | undefined, crop: string): SavedAnswer | null {
  const name = crop.trim().toLowerCase();
  if (!name || !Array.isArray(answers)) return null;
  return (
    answers.find(
      (a) =>
        isRecord(a) &&
        typeof a.question === "string" &&
        /\b(sow|sowing|plant|planting)\b/i.test(a.question) &&
        a.question.toLowerCase().includes(name),
    ) ?? null
  );
}

/** "4 days at low risk, 8 at medium and 2 at high" (levels with no days are left out). */
export function countsInWords(counts: Record<RiskLevel, number>): string {
  const parts = (["low", "medium", "high"] as const)
    .filter((level) => counts[level] > 0)
    .map((level, i) =>
      i === 0 ? `${counts[level]} ${counts[level] === 1 ? "day" : "days"} at ${level} risk` : `${counts[level]} at ${level}`,
    );
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}
