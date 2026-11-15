// The numbers behind the soil water bucket. Pure: no rendering, no dates, no randomness.
// Everything is derived from Planting["bucket"] (percentages 0 to 100, depths in mm) and, when
// the live forecast is in, the forecast rain passed by the plant view. Nothing is estimated here.
// Depths are stored in mm and shown in the field's own units (inches for US fields, mm for the
// rest) through shared/units.ts.

import type { PlantingBucket } from "@/components/plant/planting";
import type { UnitSystem } from "@/components/shared/fieldMeta";
import { convertRain, formatRain } from "@/components/shared/units";
import type { Locale } from "@/lib/i18n/locales";
import { translate } from "@/lib/i18n/translate";

export type BucketVerdict = "ready" | "wait" | "dry";

export type BucketModel = {
  /** The unit system the depths are shown in. */
  units: UnitSystem;
  /** Most water the root zone can hold, in mm: 100 % on the gauge. */
  capacityMm: number;
  /** Water in the root zone now, 0 to 100 % of capacity. */
  currentPct: number;
  currentMm: number;
  /** The "enough to plant" line, 0 to 100 % of capacity. */
  plantLinePct: number;
  plantLineMm: number;
  /** Forecast rain in mm. null = no usable figure, so no striped segment is drawn. */
  rainMm: number | null;
  /** Forecast rain as a share of capacity, not capped. */
  rainPct: number;
  /** Height of the striped segment as a share of capacity: capped at the rim. */
  rainShownPct: number;
  /** Level after the forecast rain, capped at 100 %. */
  afterPct: number;
  /** The forecast is more rain than the bucket has room for. */
  overflows: boolean;
  /** The rain figure is the live forecast (otherwise it is the one saved with the field data). */
  live: boolean;
  /**
   * The rain figure is the forecast summed over the planting days, passed in by the plant view
   * (live or a saved snapshot). False means it is the total saved with the field data, which does
   * not record the period it covers.
   */
  rainFromForecast: boolean;
  verdict: BucketVerdict;
};

export type BucketResult = { ok: true; model: BucketModel } | { ok: false; reason: string };

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isPercent = (v: unknown): v is number => isNumber(v) && v >= 0 && v <= 100;
const isDepth = (v: unknown): v is number => isNumber(v) && v >= 0;

/** Float noise guard for "reaches the line" (percentages are compared, not rounded text). */
const EPSILON = 1e-9;

/**
 * Check the bucket numbers and work out the levels and the verdict.
 * The contract types these as numbers, but the file is written by the pipeline, so every value is
 * checked: a missing or out-of-range number gives a reason instead of a wrong drawing.
 */
export function buildBucketModel(
  bucket: PlantingBucket | null | undefined,
  units: UnitSystem,
  forecastMm?: number | null,
  forecastSource?: "live" | "saved",
  locale: Locale = "en",
): BucketResult {
  if (!bucket || typeof bucket !== "object") {
    return { ok: false, reason: translate(locale, "plant.model.noNumbers") };
  }
  const raw: Record<string, unknown> = bucket;
  const { capacityMm, currentPct, plantLinePct } = raw;

  if (!isNumber(capacityMm) || capacityMm <= 0) {
    return {
      ok: false,
      reason: translate(locale, "plant.model.noCapacity"),
    };
  }
  if (!isPercent(currentPct)) {
    return {
      ok: false,
      reason: translate(locale, "plant.model.noCurrent"),
    };
  }
  if (!isPercent(plantLinePct)) {
    return {
      ok: false,
      reason: translate(locale, "plant.model.noLine"),
    };
  }

  const override = isDepth(forecastMm) ? forecastMm : null;
  const saved = isDepth(raw.forecastMm) ? raw.forecastMm : null;
  const rainMm = override ?? saved;
  const rainPct = rainMm === null ? 0 : (rainMm / capacityMm) * 100;
  const room = 100 - currentPct;
  const rainShownPct = Math.min(rainPct, room);

  const verdict: BucketVerdict =
    currentPct >= plantLinePct ? "ready" : currentPct + rainPct + EPSILON >= plantLinePct ? "wait" : "dry";

  return {
    ok: true,
    model: {
      units,
      capacityMm,
      currentPct,
      currentMm: (capacityMm * currentPct) / 100,
      plantLinePct,
      plantLineMm: (capacityMm * plantLinePct) / 100,
      rainMm,
      rainPct,
      rainShownPct,
      afterPct: currentPct + rainShownPct,
      overflows: rainPct > room + EPSILON,
      live: forecastSource === "live" && override !== null,
      rainFromForecast: override !== null,
      verdict,
    },
  };
}

/** A non-breaking space (U+00A0): a figure never splits from its unit across lines. */
const NBSP = " ";

/**
 * 58 -> "58%", 13.8 -> "14%". A share too small to round to 1 says so instead of "0%".
 * No space before the sign: these labels are set in the mono face, where a space is a full letter wide.
 */
export function formatPct(pct: number, locale: Locale = "en"): string {
  if (isTracePct(pct)) return translate(locale, "plant.model.under", { value: "1%" }).replace(/ /g, NBSP);
  return `${Math.round(pct)}%`;
}

/**
 * 88.2 mm -> "3.5 in" for a US field, "88 mm" for the rest (never breaks between the figure and
 * its unit). A trace too small to print says so ("under 0.01 in", "under 1 mm") rather than "0.0".
 * US inches take one decimal, two for a trace; millimetres are whole, which is as fine as the
 * gauge's 5 % ticks can be read.
 */
export function formatDepth(mm: number, units: UnitSystem, locale: Locale = "en"): string {
  if (isTraceDepth(mm, units)) {
    return translate(locale, "plant.model.under", { value: units === "us" ? `0.01${NBSP}in` : `1${NBSP}mm` });
  }
  return units === "us" ? formatRain(mm, "us", undefined, locale) : formatRain(mm, "metric", 0, locale);
}

/** A depth too small to print as a figure ("under 0.01 in"). */
export function isTraceDepth(mm: number, units: UnitSystem): boolean {
  const text = units === "us" ? formatRain(mm, "us") : formatRain(mm, "metric", 0);
  return mm > 0 && Number.parseFloat(text) === 0;
}

/** A share too small to round to 1 % ("under 1%"). */
export function isTracePct(pct: number): boolean {
  return pct > 0 && pct < 0.5;
}

/** Millimetres in one printed step: 0.1 in for US fields, 1 mm for the rest. */
const STEP_MM: Record<UnitSystem, number> = { us: 2.54, metric: 1 };

/**
 * A depth in printed steps (tenths of an inch, or whole millimetres), exactly as formatDepth
 * prints it. Gaps ("0.2 in short") are worked out from these so they agree with the figures
 * shown on the gauge.
 */
export function depthSteps(mm: number, units: UnitSystem): number {
  return units === "us" ? Math.round(Number(convertRain(mm, "us").toFixed(1)) * 10) : Math.round(convertRain(mm, "metric"));
}

/** 2 steps -> "0.2 in" or "2 mm"; 0 or less -> "less than 0.1 in" or "less than 1 mm". */
export function formatSteps(steps: number, units: UnitSystem, locale: Locale = "en"): string {
  if (steps < 1) return translate(locale, "plant.model.lessThan", { value: units === "us" ? `0.1${NBSP}in` : `1${NBSP}mm` });
  return formatRain(steps * STEP_MM[units], units, units === "us" ? 1 : 0, locale);
}
