// Small formatters shared by every page. Pure.

import type { RiskLevel, Source } from "@/lib/types";

export const MM_PER_INCH = 25.4;

/** 21 mm -> "0.8 in". */
export function mmToInches(mm: number, digits = 1): string {
  return `${(mm / MM_PER_INCH).toFixed(digits)} in`;
}

export function formatAcres(acres: number | undefined): string | null {
  if (acres === undefined || !Number.isFinite(acres)) return null;
  return `${acres.toLocaleString("en-US")} acres`;
}

/**
 * A point as people read it on a map: 34.98, -80.47 -> "34.98° N, 80.47° W". Two decimals is about
 * 1 km, which is as exact as the place name for a field needs. Null when the point is not a valid
 * latitude and longitude.
 */
export function formatCoordinates(lat: number, lon: number): string | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const ns = lat < 0 ? "S" : "N";
  const ew = lon < 0 ? "W" : "E";
  return `${Math.abs(lat).toFixed(2)}° ${ns}, ${Math.abs(lon).toFixed(2)}° ${ew}`;
}

/** Parse "2026-11-23" as a local calendar date (never shifted by the time zone). */
export function parseDay(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/** "2026-11-23" -> "Mon, Nov 23". */
export function formatDay(iso: string): string {
  return parseDay(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

export const RISK_WORD: Record<RiskLevel, string> = { low: "Low", medium: "Medium", high: "High" };

/** Word for a 0-100 score, used beside every score bar. */
export function scoreWord(score: number): "Low" | "Fair" | "Good" | "Best" {
  if (score >= 80) return "Best";
  if (score >= 60) return "Good";
  if (score >= 40) return "Fair";
  return "Low";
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
