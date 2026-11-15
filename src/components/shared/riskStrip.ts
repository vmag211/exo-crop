// The dry-spell risk strip's data: how often each month had a dry spell in recent years, read from a
// field's "risky-seasons" finding (data/fields/<id>.json, chart.data.series, key "drySpellRecent").
// Pass the result to <SeasonBars risk={...}> so the two-year calendar shows when the soil is exposed
// as well as when it is bare. Pure and server-safe. Nothing here is invented: every value, the years
// in the label and the unit come from the finding.

import { MONTH_SHORT, monthShort } from "@/components/shared/seasons";
import type { LoadedField } from "@/lib/content";
import type { Locale } from "@/lib/i18n/locales";

export type DrySpellRisk = {
  /** Twelve values, January to December. */
  values: number[];
  /** The series label from the data, which carries its years: "Dry spells 2010–2025". */
  label: string;
  /** "% of years". */
  unit: string;
  /** Short name of the month with the highest value (the first, if several tie): "Jun". */
  peakMonth: string;
  peakValue: number;
};

const SERIES_KEY = "drySpellRecent";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Null when the field has no "risky-seasons" finding, no recent dry-spell series, or not 12 numbers. */
export function drySpellRisk(field: LoadedField, locale: Locale = "en"): DrySpellRisk | null {
  // A live field analysed from a service with no weather has no findings at all: no strip, no throw.
  if (!Array.isArray(field.findings)) return null;
  const finding = field.findings.find((f) => f?.id === "risky-seasons");
  const data = finding?.chart?.data;
  if (!isRecord(data) || !Array.isArray(data.series)) return null;

  const series: unknown = data.series.find((s: unknown) => isRecord(s) && s.key === SERIES_KEY);
  if (!isRecord(series) || !Array.isArray(series.values) || series.values.length !== 12) return null;
  if (!series.values.every((v: unknown) => typeof v === "number" && Number.isFinite(v))) return null;
  const values = series.values as number[];

  const unit = typeof data.unit === "string" ? data.unit.trim() : "";
  const label = typeof series.label === "string" ? series.label.trim() : "";
  if (!unit || !label) return null;

  const peakValue = Math.max(...values);
  const peak = values.indexOf(peakValue);
  const names = Array.isArray(data.months) && data.months.length === 12 ? data.months : null;
  const named = names?.[peak];
  // The data's month names are English; in another language the month is named from the index.
  const peakMonth = locale !== "en" ? monthShort(locale)[peak] : typeof named === "string" && named ? named : MONTH_SHORT[peak];

  return { values, label, unit, peakMonth, peakValue };
}
