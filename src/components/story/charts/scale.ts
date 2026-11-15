// Axis maths and number words for the finding charts. Pure, no I/O, no dates from the clock.

import { intlTag, type Locale } from "@/lib/i18n/locales";
import { translateDynamic } from "@/lib/i18n/translate";

/** How many decimals a number carries, up to `cap` (14.3 -> 1, 1567 -> 0). */
export function decimalsOf(value: number, cap = 2): number {
  for (let d = 0; d < cap; d++) {
    if (Math.abs(value * 10 ** d - Math.round(value * 10 ** d)) < 1e-9) return d;
  }
  return cap;
}

/** "1,420", "11.8": fixed decimals, thousands separated. */
export function formatNumber(value: number, decimals = 0, locale: Locale = "en"): string {
  return value.toLocaleString(intlTag(locale), { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** "+0.1", "−1.3": a signed number with a true minus sign. */
export function formatSigned(value: number, decimals = 0, locale: Locale = "en"): string {
  const body = formatNumber(Math.abs(value), decimals, locale);
  if (value > 0) return `+${body}`;
  if (value < 0) return `−${body}`;
  return body;
}

export type Axis = {
  lo: number;
  hi: number;
  /** Tick values from lo to hi, evenly spaced on round numbers. */
  ticks: number[];
  /** Decimals needed to write the ticks. */
  decimals: number;
};

/**
 * Round-number axis that holds min..max in at most `maxIntervals` steps of 1, 2 or 5 times a power
 * of ten. When the data sits within one step of zero the axis starts at zero.
 */
export function niceAxis(min: number, max: number, maxIntervals = 4): Axis {
  let lo = Math.min(min, max);
  let hi = Math.max(min, max);
  if (hi - lo < 1e-9) {
    // A flat series still needs room above and below.
    const pad = Math.abs(hi) > 1e-9 ? Math.abs(hi) * 0.1 : 1;
    lo -= pad;
    hi += pad;
  }
  const rough = (hi - lo) / maxIntervals;
  const startPow = Math.floor(Math.log10(rough)) - 1;
  for (let pow = startPow; pow < startPow + 6; pow++) {
    for (const m of [1, 2, 5]) {
      const step = m * 10 ** pow;
      let a = Math.floor(lo / step + 1e-9) * step;
      const b = Math.ceil(hi / step - 1e-9) * step;
      if (lo >= 0 && a <= step) a = 0;
      const n = Math.round((b - a) / step);
      if (n >= 1 && n <= maxIntervals) {
        const decimals = Math.max(0, -pow);
        const ticks = Array.from({ length: n + 1 }, (_, i) => Number((a + i * step).toFixed(decimals)));
        return { lo: ticks[0], hi: ticks[n], ticks, decimals: Math.min(decimals, decimalsOf(step, 6)) };
      }
    }
  }
  return { lo, hi, ticks: [lo, hi], decimals: 1 };
}

/** Position of `value` on an axis, as 0 (bottom) to 1 (top). */
export function along(axis: Pick<Axis, "lo" | "hi">, value: number): number {
  return (value - axis.lo) / (axis.hi - axis.lo);
}

/** A percentage for CSS, trimmed so the markup stays short and stable. */
export function pct(fraction: number): string {
  return `${Number((fraction * 100).toFixed(3))}%`;
}

const UNIT_WORDS: Record<string, string> = { in: "inches", mm: "millimetres", cm: "centimetres" };

/** "in" -> "inches" for subtitles; other units are shown as written in the data. */
export function unitInWords(unit: string, locale: Locale = "en"): string {
  const english = UNIT_WORDS[unit] ?? unit;
  return locale === "en" || !(unit in UNIT_WORDS) ? english : translateDynamic(locale, `story.unit.${unit}`, english);
}

/** A value with its unit: "11.8 in", "44% of years". */
export function withUnit(value: string, unit: string): string {
  return unit.startsWith("%") ? `${value}${unit}` : `${value} ${unit}`;
}

/** "1 month", "6 months". */
export function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

/**
 * Splits a value written as text into its leading figure and the words after it:
 * "6% average" -> { figure: "6%", rest: " average" }. Text with no leading number has no figure.
 */
export function splitFigure(value: string): { figure: string | null; rest: string } {
  const m = /^([+\-−]?\d[\d.,]*(?:\s?(?:%|°[CF]))?)(?=\s|$)([\s\S]*)$/.exec(value.trim());
  return m ? { figure: m[1], rest: m[2] } : { figure: null, rest: value.trim() };
}

/** A pixel offset inside a plot of fixed height: whole pixels, so a 1 px grid line stays sharp. */
export function snap(fraction: number, heightPx: number): string {
  const px = Math.round(fraction * heightPx);
  return `${Math.max(0, Math.min(heightPx - 1, px))}px`;
}
