// Unit conversion and formatting for one field: US customary (inches, °F, acres, miles) for fields in
// the United States, metric (mm, °C, hectares, km) everywhere else (see FieldInfo.units).
// Pure, no I/O. Rain and depth are stored in millimetres, temperature in whatever the caller has,
// area in acres, distance in kilometres.
//
// Every formatted figure joins number and unit with a no-break space (U+00A0), so a line never
// breaks between "0.31" and "in". The .figure class (globals.css) tightens that gap for display.

import type { UnitSystem } from "@/components/shared/fieldMeta";
import { MM_PER_INCH } from "@/components/shared/format";
import { intlTag, type Locale } from "@/lib/i18n/locales";
import { translate } from "@/lib/i18n/translate";

const NBSP = " ";
const HECTARES_PER_ACRE = 0.404686;
const MILES_PER_KM = 0.621371;
const NO_DATA = "no data";

/** A figure with thousands separators and a fixed number of decimals; never "-0". */
function figureText(value: number, digits: number, locale: Locale = "en"): string {
  const rounded = Number(value.toFixed(digits));
  return (rounded === 0 ? 0 : rounded).toLocaleString(intlTag(locale), { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** One decimal below 10, none from 10 up: "7.5 km", "12 km". Judged after rounding, so 9.96 reads "10". */
function adaptiveText(value: number, locale: Locale = "en"): string {
  const oneDecimal = figureText(value, 1, locale);
  return Math.abs(Number(oneDecimal.replace(/,/g, ""))) < 10 ? oneDecimal : figureText(value, 0, locale);
}

const noData = (locale: Locale) => (locale === "en" ? NO_DATA : translate(locale, "shared.noDataShort"));

/** The unit rain and depth are shown in: "in" for US fields, "mm" for the rest. */
export function rainUnit(u: UnitSystem): "in" | "mm" {
  return u === "us" ? "in" : "mm";
}

/** Millimetres to the unit `rainUnit(u)` names, as a plain number (not rounded). 25.4 mm is 1 in. */
export function convertRain(mm: number, u: UnitSystem): number {
  return u === "us" ? mm / MM_PER_INCH : mm;
}

/**
 * Rain or depth with its unit: "0.8 in" or "21 mm". By default US inches get one decimal (two when
 * one decimal would round a real amount down to 0.0) and metric millimetres get none (one below
 * 10 mm). Pass `digits` to fix the number of decimals in either system: formatRain(7.9, "us", 2)
 * is "0.31 in" and formatRain(7.9, "metric", 0) is "8 mm".
 */
export function formatRain(mm: number, u: UnitSystem, digits?: number, locale: Locale = "en"): string {
  if (!Number.isFinite(mm)) return noData(locale);
  const unit = rainUnit(u);
  const value = convertRain(mm, u);

  if (digits !== undefined) return `${figureText(value, Math.max(0, Math.min(6, Math.round(digits))), locale)}${NBSP}${unit}`;

  if (u === "us") {
    const oneDecimal = figureText(value, 1, locale);
    const reads = Number(oneDecimal.replace(/,/g, "")) === 0 && mm !== 0 ? figureText(value, 2, locale) : oneDecimal;
    return `${reads}${NBSP}in`;
  }
  return `${adaptiveText(value, locale)}${NBSP}mm`;
}

/** A temperature given in °F, shown in the field's units: "56 °F" for US fields, "13 °C" for the rest. Whole degrees. */
export function formatTempF(f: number, u: UnitSystem, locale: Locale = "en"): string {
  if (!Number.isFinite(f)) return noData(locale);
  return u === "us" ? `${figureText(f, 0, locale)}${NBSP}°F` : `${figureText(((f - 32) * 5) / 9, 0, locale)}${NBSP}°C`;
}

/** A temperature given in °C, shown in the field's units: "13 °C" for metric fields, "56 °F" for US ones. Whole degrees. */
export function formatTempC(c: number, u: UnitSystem, locale: Locale = "en"): string {
  if (!Number.isFinite(c)) return noData(locale);
  return u === "us" ? `${figureText((c * 9) / 5 + 32, 0, locale)}${NBSP}°F` : `${figureText(c, 0, locale)}${NBSP}°C`;
}

/**
 * Field size from acres: "40 acres" for US fields, "16 ha" for the rest (1 acre = 0.404686 ha;
 * one decimal below 10 ha). Null when the size is not known, so the caller can leave it out.
 */
export function formatArea(acres: number | undefined, u: UnitSystem, locale: Locale = "en"): string | null {
  if (acres === undefined || !Number.isFinite(acres)) return null;
  if (u === "us") {
    const text = acres.toLocaleString(intlTag(locale), { maximumFractionDigits: 1 });
    return `${text}${NBSP}${translate(locale, acres === 1 ? "shared.unit.acre" : "shared.unit.acres")}`;
  }
  return `${adaptiveText(acres * HECTARES_PER_ACRE, locale)}${NBSP}ha`;
}

/** A distance given in km, shown in the field's units: "12 km" or "7.5 mi" (one decimal below 10). */
export function formatDistanceKm(km: number, u: UnitSystem, locale: Locale = "en"): string {
  if (!Number.isFinite(km)) return noData(locale);
  return u === "us" ? `${adaptiveText(km * MILES_PER_KM, locale)}${NBSP}mi` : `${adaptiveText(km, locale)}${NBSP}km`;
}
