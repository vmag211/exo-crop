// Small formatters shared by every page. Pure.

import { intlTag, type Locale } from "@/lib/i18n/locales";
import { translate } from "@/lib/i18n/translate";
import type { RiskLevel, Source } from "@/lib/types";

export const MM_PER_INCH = 25.4;

/** 21 mm -> "0.8 in". */
export function mmToInches(mm: number, digits = 1): string {
  return `${(mm / MM_PER_INCH).toFixed(digits)} in`;
}

export function formatAcres(acres: number | undefined, locale: Locale = "en"): string | null {
  if (acres === undefined || !Number.isFinite(acres)) return null;
  return `${acres.toLocaleString(intlTag(locale))} ${translate(locale, "shared.unit.acres")}`;
}

/**
 * A point as people read it on a map: 34.98, -80.47 -> "34.98° N, 80.47° W". Two decimals is about
 * 1 km, which is as exact as the place name for a field needs. Null when the point is not a valid
 * latitude and longitude.
 */
export function formatCoordinates(lat: number, lon: number, locale: Locale = "en"): string | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const ns = lat < 0 ? translate(locale, "shared.compass.s") : translate(locale, "shared.compass.n");
  const ew = lon < 0 ? translate(locale, "shared.compass.w") : translate(locale, "shared.compass.e");
  return `${Math.abs(lat).toFixed(2)}° ${ns}, ${Math.abs(lon).toFixed(2)}° ${ew}`;
}

/** Parse "2026-11-23" as a local calendar date (never shifted by the time zone). */
export function parseDay(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/** "2026-11-23" -> "Mon, Nov 23". */
export function formatDay(iso: string, locale: Locale = "en"): string {
  return parseDay(iso).toLocaleDateString(intlTag(locale), { weekday: "short", month: "short", day: "numeric" });
}

/** The English risk words. For display in either language use riskWord(level, locale). */
export const RISK_WORD: Record<RiskLevel, string> = { low: "Low", medium: "Medium", high: "High" };

/** "Low" / "Medium" / "High" in the given language (English by default). */
export function riskWord(level: RiskLevel, locale: Locale = "en"): string {
  return translate(locale, `shared.risk.${level}`);
}

/** "High risk" / "Riesgo alto": the risk word with its noun, in the right word order for the language. */
export function riskPhrase(level: RiskLevel, locale: Locale = "en"): string {
  return translate(locale, `shared.riskPhrase.${level}`);
}

export type ScoreWord = "Low" | "Fair" | "Good" | "Best";

/** The English score word for a 0-100 score. Use it for logic (`=== "Low"`); display it with scoreWord(score, locale). */
export function scoreBand(score: number): ScoreWord {
  if (score >= 80) return "Best";
  if (score >= 60) return "Good";
  if (score >= 40) return "Fair";
  return "Low";
}

/** Word for a 0-100 score, used beside every score bar. English words by default; pass a locale for display. */
export function scoreWord(score: number): ScoreWord;
export function scoreWord(score: number, locale: Locale): string;
export function scoreWord(score: number, locale: Locale = "en"): string {
  const band = scoreBand(score);
  return locale === "en" ? band : translate(locale, `shared.score.${band.toLowerCase() as Lowercase<ScoreWord>}`);
}

/** "NASA GPM IMERG ..., 2000–2025, 0.1° (~10 km)" */
export function sourceLine(source: Source): string {
  const name = source.dataset.startsWith(source.provider) ? source.dataset : `${source.provider} ${source.dataset}`;
  return [name, source.years, source.resolution].filter(Boolean).join(", ");
}

/** Same dataset listed twice (same url) is shown once. */
export function uniqueSources(sources: readonly Source[]): Source[] {
  const seen = new Set<string>();
  return sources.filter((s) => {
    const key = s.url || s.dataset;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
