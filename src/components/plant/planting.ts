// Reads the `planting` block of a field file for the When to plant view. Pure, no I/O.
// The block is typed, but the pipeline may still write something unexpected, so every value is
// checked before it is drawn. Nothing here makes a number up: it only filters and counts.

import { cropName as sharedCropName } from "@/components/shared/crops";
import { parseDay } from "@/components/shared/format";
import { intlTag, type Locale } from "@/lib/i18n/locales";
import { translateDynamic, type TFunction } from "@/lib/i18n/translate";
import type { Planting, PlantingDay, RiskLevel, SavedAnswer } from "@/lib/types";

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

/**
 * The soil water numbers. The contract has all four, but a live analysis may lack the saved rain
 * total, so that one is optional here: the gauge then draws the water in the soil with no rain stripe.
 */
export type PlantingBucket = Omit<Planting["bucket"], "forecastMm"> & { forecastMm?: number };

function isBucket(value: unknown): value is PlantingBucket {
  if (!isRecord(value)) return false;
  return (
    isNumber(value.currentPct) &&
    isNumber(value.plantLinePct) &&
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
  bucket: PlantingBucket | null;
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
export function shortDay(iso: string, locale: Locale = "en"): string {
  return parseDay(iso).toLocaleDateString(intlTag(locale), { month: "short", day: "numeric" });
}

/** A crop code from the data ("corn") as a lower-case name for a sentence, in the reader's language. */
export function cropName(locale: Locale, crop: string): string {
  const code = crop.trim().toLowerCase();
  if (!code) return crop;
  const shared = sharedCropName(crop, locale);
  return shared !== crop.trim() ? shared : translateDynamic(locale, `plant.crop.${code}`, crop.trim());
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
 * The crops the selector offers: only those the field data holds a planting forecast for. The data
 * has one forecast per field (planting.crop), so that is the whole list; other crops from the
 * rotations are not offered, because their sowing days would have to be made up.
 */
export function supportedCrops(plan: Pick<PlantingRead, "crop">): string[] {
  return plan.crop ? [plan.crop] : [];
}

// "In 6 of 24 past years around this date, a 10-day dry spell followed", "Past seasons like this
// one had a 1-in-3 chance ...": the reason strings that count past seasons, as the data wrote them.
// Spanish reasons (from the data layer) are matched too: "6 de 24 años", "temporadas pasadas".
const PAST_SEASONS =
  /\bpast\s+(\w+\s+)?(years?|seasons?|starts)\b|\b\d+\s+(of|in|de)\s+\d+\b|\b\d+-in-\d+\b|(años|temporadas|siembras)\s+(\p{L}+\s+)?pasad[oa]s/iu;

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
export function countsInWords(counts: Record<RiskLevel, number>, t: TFunction): string {
  const parts = (["low", "medium", "high"] as const)
    .filter((level) => counts[level] > 0)
    .map((level, i) => {
      const vars = { count: counts[level], level: t(`plant.riskLower.${level}`) };
      if (i > 0) return t("plant.counts.rest", vars);
      return t(counts[level] === 1 ? "plant.counts.first.one" : "plant.counts.first.other", vars);
    });
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")}${t("plant.counts.and")}${parts[parts.length - 1]}`;
}
