// The numbers behind the soil water bucket. Pure: no rendering, no dates, no randomness.
// Everything is derived from Planting["bucket"] (percentages 0 to 100, depths in mm) and, when
// the live forecast is in, the forecast rain passed by the plant view. Nothing is estimated here.

import { mmToInches } from "@/components/shared/format";
import type { Planting } from "@/lib/types";

export type BucketVerdict = "ready" | "wait" | "dry";

export type BucketModel = {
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
  bucket: Planting["bucket"] | null | undefined,
  forecastMm?: number | null,
  forecastSource?: "live" | "saved",
): BucketResult {
  if (!bucket || typeof bucket !== "object") {
    return { ok: false, reason: "This field has no soil water numbers yet, so the bucket cannot be drawn." };
  }
  const raw: Record<string, unknown> = bucket;
  const { capacityMm, currentPct, plantLinePct } = raw;

  if (!isNumber(capacityMm) || capacityMm <= 0) {
    return {
      ok: false,
      reason: "The data does not say how much water this field's root zone can hold, so the bucket has no scale.",
    };
  }
  if (!isPercent(currentPct)) {
    return {
      ok: false,
      reason: "The soil water level for this field is missing or is not between 0 and 100%.",
    };
  }
  if (!isPercent(plantLinePct)) {
    return {
      ok: false,
      reason: "The enough-to-plant level for this crop is missing or is not between 0 and 100%.",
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

const NBSP = " ";

/**
 * 58 -> "58%", 13.8 -> "14%". A share too small to round to 1 says so instead of "0%".
 * No space before the sign: these labels are set in the mono face, where a space is a full letter wide.
 */
export function formatPct(pct: number): string {
  if (pct > 0 && pct < 0.5) return `under${NBSP}1%`;
  return `${Math.round(pct)}%`;
}

/**
 * 88.2 mm -> "3.5 in" (never breaks between the figure and its unit).
 * A trace too small for one decimal gets two ("0.04 in") rather than printing "0.0 in".
 */
export function formatDepth(mm: number): string {
  const oneDecimal = mmToInches(mm);
  const text = mm > 0 && Number.parseFloat(oneDecimal) === 0 ? mmToInches(mm, 2) : oneDecimal;
  if (mm > 0 && Number.parseFloat(text) === 0) return `under 0.01${NBSP}in`;
  return text.replace(" ", NBSP);
}

/**
 * A depth in tenths of an inch, exactly as formatDepth prints it. Gaps ("0.2 in short") are worked
 * out from these so they agree with the figures shown on the gauge.
 */
export function depthTenths(mm: number): number {
  return Math.round(Number.parseFloat(mmToInches(mm)) * 10);
}

/** 2 -> "0.2 in"; 0 or less -> "less than 0.1 in". */
export function formatTenths(tenths: number): string {
  if (tenths < 1) return `less than 0.1${NBSP}in`;
  return `${(tenths / 10).toFixed(1)}${NBSP}in`;
}
