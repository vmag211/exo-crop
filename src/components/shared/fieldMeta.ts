// What kind of field this is and what we can honestly say about it: live or frozen sample, which
// region and country, which unit system, and which public data services had nothing for this spot.
// Pure, no I/O, safe on the server and in the browser.
//
// A field's `_meta` block is written by different producers (the mock generator, the pipeline, the
// live analysis on the server) and its type in src/lib/content.ts may lag behind them, so it is read
// here defensively through `unknown`: every key is type-checked and a wrong shape means "not given".

import { monthShort, seasonShiftOfField } from "@/components/shared/seasons";
import type { Locale } from "@/lib/i18n/locales";
import { translate, translateDynamic } from "@/lib/i18n/translate";
import { REGION_LABEL as REGION_NAMES, regionOfField } from "@/lib/regions";
import type { LoadedField } from "@/lib/content";
import { formatCoordinates } from "@/components/shared/format";
import { SIX_COUNTY_BBOX } from "@/components/shared/geo/projection";
import type { Region } from "@/components/shared/seasons";
import { isLiveFieldId } from "@/lib/fieldId";

export type UnitSystem = "us" | "metric";

/** The public data services a field's analysis can lean on. Keys match `_meta.sourcesUnavailable`. */
export type SourceKey = "power" | "ssurgo" | "open-meteo" | "cdl" | "modis" | "census" | "gibs" | "geocoding";

/** A part of the field pages that needs data and so can have none ("Not enough data"). */
export type FieldPart =
  | "bare-months"
  | "risky-seasons"
  | "water-trend"
  | "erosion"
  | "frost"
  | "cropHistory"
  | "soil"
  | "strategies"
  | "planting"
  | "forecast"
  | "map";

export type FieldInfo = {
  /** Analysed on demand from public services (a live id), not read from the frozen JSON. */
  live: boolean;
  /** Placeholder numbers from the mock generator: show them as a sample, never as measurements. */
  sample: boolean;
  /** Only coarse (about 10 km) data is available here, so the field-scale claims are softer. */
  coarse: boolean;
  region: Region;
  /** Months this place's calendar sits from its region's base calendar (pass to SeasonBars / layoutSeasons). */
  seasonShift: number;
  /** Plain words for the region, for headings and captions. */
  regionLabel: string;
  country: string | null;
  /** State, department or province, when known. */
  admin: string | null;
  /** The place as a grower would say it: "Union County, NC", else admin and country, else coordinates. */
  place: string;
  units: UnitSystem;
  /** Keys or names of the services that had nothing for this spot (live fields only). */
  sourcesUnavailable: string[];
  /** ISO timestamp of the live analysis. */
  fetchedAt: string | null;
  note: string | null;
  cropHistoryNote: string | null;
  /** The point lies inside the six North Carolina counties the bundled county map covers. */
  inSixCounties: boolean;
};

// ---- reading `_meta` ----

function readMeta(field: LoadedField): Record<string, unknown> {
  const raw: unknown = (field as { _meta?: unknown })._meta;
  return typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

/** A non-empty trimmed string, else null. */
function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

// USPS codes of the US states, DC and the territories: "Union County, NC" is in the United States.
const US_STATE_CODES = new Set(
  (
    "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY " +
    "DC PR VI GU AS MP"
  ).split(" "),
);

/** The trailing ", NC" of a county name, when it is a US state code. */
function usStateFromPlace(place: string | null): boolean {
  if (!place) return false;
  const match = /,\s*([A-Z]{2})\s*$/.exec(place);
  return match !== null && US_STATE_CODES.has(match[1]);
}

/** "US", "USA", "U.S.", "United States", "United States of America". */
function isUsCountry(country: string): boolean {
  return /^(us|usa|united states)(\s|,|$)/.test(country.trim().toLowerCase().replace(/\./g, ""));
}

// ---- the field's facts ----

// The full region names from src/lib/regions.ts, plus the frozen Honduras field's own wording.
const REGION_LABEL: Record<string, string> = {
  ...REGION_NAMES,
  choluteca: "Dry Corridor, Honduras",
};

/** The plain-words name of a region ("Corn Belt" / "Cinturón del maíz") in the given language. */
export function regionName(region: string, locale: Locale = "en"): string {
  return regionLabelOf(region, locale);
}

function regionLabelOf(region: string, locale: Locale = "en"): string {
  const known = Object.prototype.hasOwnProperty.call(REGION_LABEL, region) ? REGION_LABEL[region] : null;
  if (known) return locale === "en" ? known : translateDynamic(locale, `shared.region.${region}`, known);
  return region
    .replace(/[-_]+/g, " ")
    .trim()
    .split(/\s+/)
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : word))
    .join(" ");
}

/**
 * Everything the pages need to know about a field's origin, in one place: live or sample, region,
 * country, unit system, services without data. Reads `_meta` defensively, so it is safe on any
 * field, including ones written before the live-field keys existed. Pure.
 */
export function fieldInfo(field: LoadedField, locale: Locale = "en"): FieldInfo {
  const meta = readMeta(field);
  const county = text(field.county);

  const live = meta.live === true || isLiveFieldId(field.id);
  const sample = meta.mock === true;
  const coarse = meta.coarse === true;

  const metaRegion = text(meta.region);
  const region = regionOfField(field as Parameters<typeof regionOfField>[0]);
  const seasonShift = seasonShiftOfField(field);

  const admin = text(meta.admin);
  const country = text(meta.country) ?? (region === "choluteca" ? "Honduras" : usStateFromPlace(county) ? "United States" : null);

  const units: UnitSystem = country ? (isUsCountry(country) ? "us" : "metric") : region === "piedmont" ? "us" : "metric";

  // `country` stays as written (the unit system is decided from it); only the words shown are translated.
  const countryShown = country && locale !== "en" ? translateDynamic(locale, `shared.country.${country}`, country) : country;
  const adminAndCountry = [admin, countryShown].filter(Boolean).join(", ");
  const place =
    county ??
    (adminAndCountry || (formatCoordinates(field.lat, field.lon, locale) ?? text(field.name) ?? translate(locale, "shared.field.thisField")));

  const inSixCounties =
    Number.isFinite(field.lat) &&
    Number.isFinite(field.lon) &&
    field.lon >= SIX_COUNTY_BBOX.west &&
    field.lon <= SIX_COUNTY_BBOX.east &&
    field.lat >= SIX_COUNTY_BBOX.south &&
    field.lat <= SIX_COUNTY_BBOX.north;

  // A live field with no region key that lies outside the six North Carolina counties is not in the
  // Piedmont: the "piedmont" region is only the season-window default, so never name it as the place.
  const regionLabel =
    metaRegion === null && live && region === "piedmont" && !inSixCounties
      ? adminAndCountry || translate(locale, "shared.field.regionUnknown")
      : regionLabelOf(region, locale);

  const unavailable = Array.isArray(meta.sourcesUnavailable)
    ? (meta.sourcesUnavailable as unknown[]).filter((s): s is string => typeof s === "string" && s.trim() !== "")
    : [];

  return {
    seasonShift,
    live,
    sample,
    coarse,
    region,
    regionLabel,
    country,
    admin,
    place,
    units,
    sourcesUnavailable: unavailable,
    fetchedAt: text(meta.fetchedAt),
    note: text(meta.note),
    cropHistoryNote: text(meta.cropHistoryNote),
    inSixCounties,
  };
}

// ---- data sources ----

/** Names for the public services, as shown in captions and in "no data" sentences. */
export const SOURCE_LABEL: Record<SourceKey, string> = {
  power: "NASA POWER (daily weather)",
  ssurgo: "USDA SSURGO soil survey",
  "open-meteo": "Open-Meteo forecast",
  cdl: "USDA Cropland Data Layer",
  modis: "NASA MODIS greenness (NDVI)",
  census: "US Census geocoder",
  gibs: "NASA GIBS satellite imagery",
  geocoding: "Open-Meteo place search",
};

/**
 * The label for a source key ("power" -> "NASA POWER (daily weather)"), matched without regard to
 * case. A name that is not a known key comes back as given.
 */
export function sourceLabel(keyOrName: string, locale: Locale = "en"): string {
  const key = keyOrName.trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(SOURCE_LABEL, key)) return labelOfSource(key as SourceKey, locale);
  // A full dataset name from the analysis (e.g. the MODIS product string) maps to its short label too.
  const matched = keyOfName(keyOrName);
  return matched ? labelOfSource(matched, locale) : keyOrName;
}

/** The label of a known service in the given language (dataset names stay as they are; only the bracketed words change). */
function labelOfSource(key: SourceKey, locale: Locale): string {
  return locale === "en" ? SOURCE_LABEL[key] : translateDynamic(locale, `shared.sourceLabel.${key}`, SOURCE_LABEL[key]);
}

/** Which services feed which part of the field pages. */
const PART_SOURCES: Record<FieldPart, readonly SourceKey[]> = {
  "bare-months": ["modis"],
  "risky-seasons": ["power"],
  "water-trend": ["power"],
  erosion: ["ssurgo", "power"],
  frost: ["power"],
  cropHistory: ["cdl"],
  soil: ["ssurgo"],
  planting: ["power", "ssurgo"],
  forecast: ["open-meteo"],
  strategies: ["power", "ssurgo", "modis", "cdl"],
  map: ["gibs"],
};

/** Lower case with everything but letters and digits dropped, so "Open-Meteo" matches "open_meteo". */
const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The source a `sourcesUnavailable` entry names: by key, by full label or by label without its bracket. */
function keyOfName(name: string): SourceKey | null {
  const wanted = squash(name);
  if (!wanted) return null;
  // The analysis names the MODIS product in full ("MODIS/Terra Vegetation Indices 16-Day 250 m (MOD13Q1) via ORNL DAAC").
  if (/modis|mod13|ndvi/i.test(name)) return "modis";
  for (const key of Object.keys(SOURCE_LABEL) as SourceKey[]) {
    const label = SOURCE_LABEL[key];
    if (squash(key) === wanted || squash(label) === wanted || squash(label.replace(/\s*\(.*\)\s*$/, "")) === wanted) return key;
  }
  return null;
}

/**
 * The labels of the services that feed this part and had nothing for this spot, in the order the
 * part uses them. Empty when none is known to be missing (including for every frozen field).
 */
export function missingSources(info: FieldInfo, part: FieldPart, locale: Locale = "en"): string[] {
  const unavailable = new Set<SourceKey>();
  for (const name of info.sourcesUnavailable) {
    const key = keyOfName(name);
    if (key) unavailable.add(key);
  }
  return PART_SOURCES[part].filter((key) => unavailable.has(key)).map((key) => labelOfSource(key, locale));
}

/** "A", "A and B", "A, B and C". */
function joinWithAnd(items: readonly string[], locale: Locale): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")}${translate(locale, "shared.listAnd")}${items[items.length - 1]}`;
}

/**
 * One plain reason for a "Not enough data" block: which services had nothing, plus the known
 * coverage limit when the field is outside the United States. Never claims more than is known.
 */
export function notEnoughDataReason(info: FieldInfo, part: FieldPart, locale: Locale = "en"): string {
  const sentences: string[] = [];

  const missing = missingSources(info, part, locale);
  if (missing.length > 0) sentences.push(translate(locale, "shared.reason.noData", { sources: joinWithAnd(missing, locale) }));

  const outsideUs = info.country !== null && !isUsCountry(info.country);
  if (part === "cropHistory" && outsideUs) sentences.push(translate(locale, "shared.reason.cdlUsOnly"));
  if (part === "soil" && outsideUs) sentences.push(translate(locale, "shared.reason.soilUsOnly"));

  return sentences.length > 0 ? sentences.join(" ") : translate(locale, "shared.reason.unavailable");
}

/** When a live analysis was made, as "14 Nov 2026" / "14 nov 2026" (UTC); null when there is no usable timestamp. */
export function fetchedOn(info: FieldInfo, locale: Locale = "en"): string | null {
  if (!info.fetchedAt) return null;
  const at = new Date(info.fetchedAt); // parses the given string: not the current time
  if (Number.isNaN(at.getTime())) return null;
  const month = monthShort(locale)[at.getUTCMonth()];
  return `${at.getUTCDate()} ${locale === "en" ? month : month.toLowerCase()} ${at.getUTCFullYear()}`;
}
