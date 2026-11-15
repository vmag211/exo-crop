// Type guards for findings[].chart.data. The contract types it as unknown (src/lib/types.ts), so
// nothing is drawn until the shape is checked. Shapes follow data/README.md, "findings[].chart.data
// shapes". Each parser returns the checked data, or a plain reason the card shows under
// "Not enough data". Pure, no I/O.

import { monthShort } from "@/components/shared/seasons";
import type { Locale } from "@/lib/i18n/locales";
import { translate, type MessageKey } from "@/lib/i18n/translate";
import type { RiskLevel } from "@/lib/types";

export type Parsed<T> = { ok: true; data: T } | { ok: false; reason: string };

/** A failed parse: the plain reason the card shows under "Not enough data", in the reader's language. */
const failure = (locale: Locale, key: MessageKey): { ok: false; reason: string } => ({ ok: false, reason: translate(locale, key) });

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function isNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}
function isText(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}
function isTwelve<T>(v: unknown, test: (x: unknown) => x is T): v is T[] {
  return Array.isArray(v) && v.length === 12 && v.every(test);
}

// --- months (bare-months) ---------------------------------------------------------------------

export type CoverState = "bare" | "partial" | "crop";
const isCover = (v: unknown): v is CoverState => v === "bare" || v === "partial" || v === "crop";

export type MonthsData = {
  months: string[];
  cover: CoverState[];
  /** Greenness per month, or null when the file has no usable NDVI values. */
  ndvi: number[] | null;
  bareCount: number;
};

export function parseMonths(data: unknown, locale: Locale = "en"): Parsed<MonthsData> {
  const fail = (key: MessageKey) => failure(locale, key);
  if (!isRecord(data)) return fail("story.guard.monthsMissing");
  if (!isTwelve(data.months, isText)) return fail("story.guard.twelveMonths");
  if (!isTwelve(data.cover, isCover)) {
    return fail("story.guard.coverState");
  }
  const bareCount = isNum(data.bareCount) && data.bareCount >= 0 && data.bareCount <= 12 ? data.bareCount : null;
  if (bareCount === null) return fail("story.guard.bareCount");
  // Greenness over farmland runs from about 0 (bare) to 1 (dense crop). Anything else is not drawn.
  const ndviOk = isTwelve(data.ndvi, isNum) && data.ndvi.every((v) => v >= 0 && v <= 1);
  return {
    ok: true,
    data: { months: data.months, cover: data.cover, ndvi: ndviOk ? (data.ndvi as number[]) : null, bareCount },
  };
}

/** "Nov to Apr": the runs of bare months, read round the year end ("Dec, Jan" is one run). "All year" when every month is bare. */
export function bareRuns(cover: readonly CoverState[], months: readonly string[], locale: Locale = "en"): string {
  const bare = cover.map((c) => c === "bare");
  if (bare.every(Boolean)) return translate(locale, "story.allYear");
  const runs: string[] = [];
  for (let i = 0; i < 12; i++) {
    if (!bare[i] || bare[(i + 11) % 12]) continue;
    let end = i;
    while (bare[(end + 1) % 12]) end = (end + 1) % 12;
    // Spanish month names are written in lower case inside a phrase ("nov a abr"); the phrase starts with a capital.
    const name = (m: number) => (locale === "en" ? months[m] : months[m].toLowerCase());
    runs.push(end === i ? name(i) : translate(locale, "story.range", { from: name(i), to: name(end) }));
  }
  const text = runs.join(", ");
  return locale === "en" || !text ? text : text[0].toUpperCase() + text.slice(1);
}

// --- monthlyBars (risky-seasons) --------------------------------------------------------------

export type BarSeries = { key: string; label: string; values: number[] };
export type MonthlyBarsData = { months: string[]; unit: string; series: BarSeries[] };

const isBarValue = (v: unknown): v is number => isNum(v) && v >= 0;

export function parseMonthlyBars(data: unknown, locale: Locale = "en"): Parsed<MonthlyBarsData> {
  const fail = (key: MessageKey) => failure(locale, key);
  if (!isRecord(data)) return fail("story.guard.riskMissing");
  if (!isTwelve(data.months, isText)) return fail("story.guard.twelveMonths");
  if (!isText(data.unit)) return fail("story.guard.noUnit");
  if (!Array.isArray(data.series) || data.series.length === 0) return fail("story.guard.noSeries");
  const series: BarSeries[] = [];
  for (const s of data.series) {
    if (!isRecord(s) || !isText(s.label) || !isTwelve(s.values, isBarValue)) {
      return fail("story.guard.badSeries");
    }
    series.push({ key: isText(s.key) ? s.key : s.label, label: s.label, values: s.values });
  }
  return { ok: true, data: { months: data.months, unit: data.unit.trim(), series } };
}

// --- line (water-trend) -----------------------------------------------------------------------

export type TrendDirection = "up" | "down" | "flat";
export type LinePoint = { year: number; value: number };
export type LineData = {
  metric: string;
  unit: string;
  /** Sorted by year, one point per year. */
  points: LinePoint[];
  /** null when the file states no usable trend. */
  trend: { direction: TrendDirection; perDecade: number } | null;
};

export function parseLine(data: unknown, locale: Locale = "en"): Parsed<LineData> {
  const fail = (key: MessageKey) => failure(locale, key);
  if (!isRecord(data)) return fail("story.guard.lineMissing");
  if (!isText(data.metric)) return fail("story.guard.noMetric");
  if (!isText(data.unit)) return fail("story.guard.noUnit");
  if (!Array.isArray(data.points)) return fail("story.guard.noPoints");
  const byYear = new Map<number, number>();
  for (const p of data.points) {
    if (!isRecord(p) || !isNum(p.year) || !Number.isInteger(p.year) || !isNum(p.value)) {
      return fail("story.guard.badPoint");
    }
    byYear.set(p.year, p.value);
  }
  if (byYear.size < 3) return fail("story.guard.fewYears");
  const points = [...byYear].map(([year, value]) => ({ year, value })).sort((a, b) => a.year - b.year);

  const t = data.trend;
  const trend =
    isRecord(t) && (t.direction === "up" || t.direction === "down" || t.direction === "flat") && isNum(t.perDecade)
      ? { direction: t.direction as TrendDirection, perDecade: t.perDecade }
      : null;
  return { ok: true, data: { metric: data.metric.trim(), unit: data.unit.trim(), points, trend } };
}

// --- level (erosion) --------------------------------------------------------------------------

export type LevelData = { level: RiskLevel; reasons: { label: string; value: string }[] };

export function parseLevel(data: unknown, locale: Locale = "en"): Parsed<LevelData> {
  const fail = (key: MessageKey) => failure(locale, key);
  if (!isRecord(data)) return fail("story.guard.levelMissing");
  const level = data.level;
  if (level !== "low" && level !== "medium" && level !== "high") {
    return fail("story.guard.noLevel");
  }
  const reasons: LevelData["reasons"] = [];
  if (Array.isArray(data.reasons)) {
    for (const r of data.reasons) {
      if (!isRecord(r) || !isText(r.label)) continue;
      if (isText(r.value)) reasons.push({ label: r.label, value: r.value });
      else if (isNum(r.value)) reasons.push({ label: r.label, value: String(r.value) });
    }
  }
  return { ok: true, data: { level, reasons } };
}

// --- dateRange (frost) ------------------------------------------------------------------------

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;
export const DAYS_IN_YEAR = 365;
export { DAYS_IN_MONTH };

/** A calendar day in a 365-day year. `doy` is 0 for 1 January. */
export type MonthDay = { month: number; day: number; doy: number };

/** "04-06" -> 6 April. Returns null for anything that is not a real "MM-DD" date. */
export function parseMonthDay(v: unknown): MonthDay | null {
  if (typeof v !== "string") return null;
  const m = /^(\d{1,2})-(\d{1,2})$/.exec(v.trim());
  if (!m) return null;
  const month = Number(m[1]) - 1;
  const day = Number(m[2]);
  if (month < 0 || month > 11 || day < 1) return null;
  // 29 February is drawn on 28 February: the bar is a 365-day year.
  const max = month === 1 ? 29 : DAYS_IN_MONTH[month];
  if (day > max) return null;
  const before = DAYS_IN_MONTH.slice(0, month).reduce((sum, d) => sum + d, 0);
  return { month, day, doy: before + Math.min(day, DAYS_IN_MONTH[month]) - 1 };
}

/** A frost date as people write it: "Apr 6" in English, "6 abr" in Spanish. */
export function monthDayText(d: { month: number; day: number }, locale: Locale = "en"): string {
  const month = monthShort(locale)[d.month];
  return locale === "en" ? `${month} ${d.day}` : `${d.day} ${month.toLowerCase()}`;
}

export type FrostDate = { median: MonthDay; early: MonthDay; late: MonthDay };
export type DateRangeData = {
  lastSpringFrost: FrostDate | null;
  firstFallFrost: FrostDate | null;
  frostFreeDays: number | null;
  /** Air temperature that counts as frost, in °F. */
  thresholdF: number | null;
  note: string | null;
};

function parseFrostDate(v: unknown): FrostDate | null | "bad" {
  if (v === null || v === undefined) return null;
  if (!isRecord(v)) return "bad";
  const median = parseMonthDay(v.median);
  const early = parseMonthDay(v.early);
  const late = parseMonthDay(v.late);
  if (!median || !early || !late) return "bad";
  if (early.doy > median.doy || median.doy > late.doy) return "bad";
  return { median, early, late };
}

export function parseDateRange(data: unknown, locale: Locale = "en"): Parsed<DateRangeData> {
  const fail = (key: MessageKey) => failure(locale, key);
  if (!isRecord(data)) return fail("story.guard.frostMissing");
  const spring = parseFrostDate(data.lastSpringFrost);
  const fall = parseFrostDate(data.firstFallFrost);
  if (spring === "bad" || fall === "bad") {
    return fail("story.guard.badFrostDate");
  }
  const note = isText(data.note) ? data.note.trim() : null;
  if ((spring === null) !== (fall === null)) {
    return fail("story.guard.oneFrostDate");
  }
  if (spring && fall && spring.median.doy >= fall.median.doy) {
    return fail("story.guard.frostOrder");
  }
  const frostFreeDays = isNum(data.frostFreeDays) && data.frostFreeDays >= 0 ? data.frostFreeDays : null;
  if (!spring && !fall && !note && frostFreeDays === null) return fail("story.guard.noFrost");
  return {
    ok: true,
    data: {
      lastSpringFrost: spring,
      firstFallFrost: fall,
      frostFreeDays,
      thresholdF: isNum(data.thresholdF) ? data.thresholdF : null,
      note,
    },
  };
}
