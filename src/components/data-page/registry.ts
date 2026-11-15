// Builds the dataset list for /data from two things: the Source objects cited in the field files
// (the real dataset names, years, resolution and URLs) and the plain-language catalogue.
// Pure functions, server side. Everything read from the field files is checked with type guards,
// because the pipeline rewrites those files.

import {
  CATALOG,
  GROUP_ORDER,
  type CatalogEntry,
  type DatasetGroup,
  type DatasetSource,
  type LiveInfo,
} from "@/components/data-page/catalog";
import { monthLong } from "@/components/shared/seasons";
import type { LoadedField } from "@/lib/content";
import { intlTag, type Locale } from "@/lib/i18n/locales";
import { translate, translateDynamic, type MessageKey } from "@/lib/i18n/translate";
import type { FindingId, Source, SourceProvider } from "@/lib/types";

/** Where on the site a dataset is cited. */
export type Place = FindingId | "evidence" | "answers";

const PLACE_ORDER: Place[] = ["bare-months", "risky-seasons", "water-trend", "erosion", "frost", "evidence", "answers"];
const PLACE_KEY: Record<Place, MessageKey> = {
  "bare-months": "dataPage.place.bare-months",
  "risky-seasons": "dataPage.place.risky-seasons",
  "water-trend": "dataPage.place.water-trend",
  erosion: "dataPage.place.erosion",
  frost: "dataPage.place.frost",
  evidence: "dataPage.place.evidence",
  answers: "dataPage.place.answers",
};

/** The `where` labels of catalog.ts, as message keys. */
const WHERE_KEY: Record<string, MessageKey> = {
  "This page": "dataPage.where.thisPage",
  "The flight to your field": "dataPage.where.flight",
  "The map outside the six counties": "dataPage.where.mapOutside",
  "The field locator": "dataPage.where.locator",
  "Find your field": "dataPage.where.findField",
  "When to plant": "dataPage.where.whenToPlant",
  "Fields you search for": "dataPage.where.searched",
  "Every map": "dataPage.where.everyMap",
};

/** A catalogue sentence in the given language; English is the text in catalog.ts itself. */
function catalogText(locale: Locale, key: string, field: "kind" | "measures" | "use" | "note", english: string): string {
  return locale === "en" ? english : translateDynamic(locale, `dataPage.cat.${key}.${field}`, english);
}

export type YearSpan = {
  start: number;
  /** null: still running ("1998-present"). */
  end: number | null;
};

export type GroundSize = {
  metres: number;
  /** True when the source gives degrees only and we converted at about 111 km per degree. */
  fromDegrees: boolean;
};

export type ResolvedDataset = {
  key: string;
  group: DatasetGroup;
  short: string;
  kind: string;
  measures: string;
  use: string;
  credit?: { text: string; url: string };
  /** "field": evidence cited in the field files. "site": used by the site itself (maps, search, pictures). */
  scope: CatalogEntry["scope"];
  /** Set when the app also reads this live, for a point you search for. */
  live?: LiveInfo;
  /** Name, years, resolution and link: from the field files when cited, else the documented fallback. */
  source: DatasetSource;
  /** True when `source` came from a Source object in the field files. */
  fromData: boolean;
  /** Other Source objects for the same dataset that differ in name, years or resolution. */
  variants: DatasetSource[];
  /** Where it shows up, in reading order. */
  places: string[];
  /** Evidence dataset that no loaded field file cites. */
  uncited: boolean;
  span: YearSpan | null;
  ground: GroundSize | null;
};

/** A source cited in the field files that the catalogue has no entry for (guides, references). */
export type Reference = {
  source: DatasetSource;
  places: string[];
};

export type Registry = {
  groups: Record<DatasetGroup, ResolvedDataset[]>;
  all: ResolvedDataset[];
  references: Reference[];
  /** Shared scale for the "years covered" tracks, or null when no span could be read. */
  axis: { min: number; max: number } | null;
  /** Length of the NASA field record in years, e.g. 25, or null. */
  nasaRecordYears: number | null;
};

// ---------------------------------------------------------------- guards and parsers

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function optionalText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

/** A Source object with at least a dataset name, a provider and a link. */
export function readSource(value: unknown): DatasetSource | null {
  if (!isRecord(value)) return null;
  const dataset = optionalText(value.dataset);
  const provider = optionalText(value.provider);
  const url = optionalText(value.url);
  if (!dataset || !provider || !url || !/^https?:\/\//.test(url)) return null;
  return { dataset, provider, url, years: optionalText(value.years), resolution: optionalText(value.resolution) };
}

const CONTRACT_PROVIDERS: readonly string[] = ["NASA", "USDA", "Open-Meteo", "FAO", "CoCoRaHS"] satisfies SourceProvider[];

/** The contract's Source type, for SourceCaption. Census sources have no contract provider: null. */
export function toContractSource(source: DatasetSource): Source | null {
  if (!CONTRACT_PROVIDERS.includes(source.provider)) return null;
  return { ...source, provider: source.provider as SourceProvider };
}

/**
 * Sources the pipeline no longer reads. The sample field files still cite USDA AMS Market News;
 * commit 0dc4b99 dropped it (prices now come from NASS QuickStats), so it is not listed as used.
 */
const RETIRED = /Market News/i;

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

const YEAR = "(?:19|20)\\d{2}";

/** "2000–2025", "2000-2025", "1998-present", "2018–2025 (sparse overpasses)", "2000", "December 2004". */
export function parseYears(text: string | undefined): YearSpan | null {
  if (!text) return null;
  // A calendar date ("2026-11-14 snapshot") is not a span of years.
  if (/\d{4}-\d{2}-\d{2}/.test(text)) return null;
  const range = new RegExp(`(${YEAR})\\s*(?:[–—-]|to)\\s*(${YEAR}|present|now)`, "i").exec(text);
  if (range) {
    const start = Number(range[1]);
    const end = /^\d/.test(range[2]) ? Number(range[2]) : null;
    if (end !== null && end < start) return null;
    return { start, end };
  }
  const years = text.match(new RegExp(`\\b${YEAR}\\b`, "g"));
  if (years && years.length === 1) {
    const year = Number(years[0]);
    return { start: year, end: year };
  }
  return null;
}

const KM_PER_DEGREE = 111.32;

/**
 * Size of one reading on the ground, in metres: "9 km", "0.1° (~10 km)", "250 m, 16-day",
 * "1-25 km" (the coarser end), or degrees only ("0.5° × 0.625°", converted). Map scales
 * ("1:24,000") and words ("county", "point") give null.
 */
export function parseGround(text: string | undefined): GroundSize | null {
  if (!text) return null;
  const metric = /(\d[\d,]*(?:\.\d+)?)\s*(?:[-–]\s*(\d[\d,]*(?:\.\d+)?)\s*)?(km|m)\b/i.exec(text);
  if (metric) {
    const value = Number((metric[2] ?? metric[1]).replace(/,/g, ""));
    const metres = metric[3].toLowerCase() === "km" ? value * 1000 : value;
    if (Number.isFinite(metres) && metres > 0) return { metres, fromDegrees: false };
  }
  // "0.5° × 0.625°" and "0.5 x 0.625 deg" both read as 0.5 degrees (the latitude step).
  const degrees =
    /(\d+(?:\.\d+)?)\s*(?:°|deg)?\s*[x×]\s*\d+(?:\.\d+)?\s*(?:°|deg\b)/i.exec(text) ??
    /(\d+(?:\.\d+)?)\s*(?:°|deg\b)/i.exec(text);
  if (degrees) {
    const metres = Number(degrees[1]) * KM_PER_DEGREE * 1000;
    if (Number.isFinite(metres) && metres > 0) return { metres, fromDegrees: true };
  }
  return null;
}

const EN_MONTH_WORDS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** The few English words the dataset sources use for resolution and years, in Spanish. Longest phrases first. */
const FACT_WORDS_ES: readonly (readonly [RegExp, string])[] = [
  [/(\d+(?:\.\d+)?)\s*deg\b/gi, "$1°"],
  [/(\d+(?:\.\d+)?°) grid is resampled/gi, "cuadrícula de $1 remuestreada"],
  [/(\d+(?:\.\d+)?)\s*arc-min\b/gi, "$1 min de arco"],
  [/(\d+)-hourly\b/gi, "cada $1 horas"],
  [/(\d+)-day\b/gi, "cada $1 días"],
  [/daily mean/gi, "promedio diario"],
  [/daily aggregates/gi, "agregados diarios"],
  [/\bdaily\b/gi, "diaria"],
  [/\bbest-match models\b/gi, "modelos de mejor ajuste"],
  [/\bsparse overpasses\b/gi, "pasadas espaciadas"],
  [/(\d{4}[–-]\d{4}) projections/gi, "proyecciones $1"],
  [/\bsoil map units\b/gi, "unidades de mapa de suelos"],
  [/\bfield polygons\b/gi, "polígonos de campos"],
  [/\bpoint gauges\b/gi, "pluviómetros puntuales"],
  [/\bforecast\b/gi, "pronóstico"],
  [/\bcounty\b/gi, "condado"],
  [/\babout\b/gi, "unos"],
];

/**
 * A resolution or years string from a Source ("0.1° (~10 km), daily", "December 2004") in Spanish. Words it does
 * not know stay as written, so a new source never breaks; English returns the text as it is.
 */
export function localizeFact(text: string, locale: Locale = "en"): string {
  if (locale === "en") return text;
  let out = text;
  for (const [pattern, replacement] of FACT_WORDS_ES) out = out.replace(pattern, replacement);
  const months = monthLong(locale);
  return out.replace(new RegExp(`\\b(${EN_MONTH_WORDS.join("|")})\\s+(\\d{4})\\b`, "g"), (_, month: string, year: string) => {
    return `${months[EN_MONTH_WORDS.indexOf(month)]} de ${year}`;
  });
}

/** "2000-2025" -> "2000–2025" (en dash between years only). In Spanish "1998-present" reads "1998–presente". */
export function tidyYears(text: string, locale: Locale = "en"): string {
  const tidy = text.replace(new RegExp(`(${YEAR})\\s*-\\s*(${YEAR}|present)`, "g"), "$1–$2");
  if (locale === "en") return tidy;
  return localizeFact(tidy.replace(new RegExp(`(${YEAR})–present\\b`, "g"), "$1–presente"), locale);
}

/** 30 -> "30 m", 9000 -> "9 km", 55660 -> "56 km". */
export function formatMetres(metres: number, locale: Locale = "en"): string {
  const tag = intlTag(locale);
  if (metres < 1000) return `${Math.round(metres).toLocaleString(tag)} m`;
  const km = metres / 1000;
  return `${(km < 10 ? Math.round(km * 10) / 10 : Math.round(km)).toLocaleString(tag)} km`;
}

/** The same size in feet or miles, to two significant figures: 30 -> "98 ft", 9000 -> "5.6 mi". */
export function formatUsLength(metres: number, locale: Locale = "en"): string {
  const tag = intlTag(locale);
  const miles = metres / 1609.344;
  if (miles >= 0.5) return `${Number(miles.toPrecision(2)).toLocaleString(tag)} mi`;
  return `${Number((metres * 3.28084).toPrecision(2)).toLocaleString(tag)} ft`;
}

// ---------------------------------------------------------------- collecting

type Citation = { source: DatasetSource; place: Place; fieldId: string };

function collect(fields: readonly LoadedField[]): Citation[] {
  const out: Citation[] = [];
  const add = (value: unknown, place: Place, fieldId: string) => {
    const source = readSource(value);
    if (source && !RETIRED.test(`${source.provider} ${source.dataset}`)) out.push({ source, place, fieldId });
  };
  for (const field of fields) {
    const raw: unknown = field;
    if (!isRecord(raw)) continue;
    const fieldId = typeof raw.id === "string" ? raw.id : "";
    for (const finding of list(raw.findings)) {
      if (!isRecord(finding)) continue;
      const id = finding.id;
      if (typeof id !== "string" || !(PLACE_ORDER as string[]).includes(id)) continue;
      for (const s of list(finding.sources)) add(s, id as Place, fieldId);
    }
    for (const strategy of list(raw.strategies)) {
      if (!isRecord(strategy)) continue;
      for (const item of list(strategy.evidence)) if (isRecord(item)) add(item.source, "evidence", fieldId);
    }
    for (const answer of list(raw.savedAnswers)) {
      if (!isRecord(answer)) continue;
      for (const s of list(answer.sources)) add(s, "answers", fieldId);
    }
  }
  return out;
}

function sameSource(a: DatasetSource, b: DatasetSource): boolean {
  return a.dataset === b.dataset && a.url === b.url && a.years === b.years && a.resolution === b.resolution;
}

/** Distinct sources, most cited first (ties keep first-seen order). */
function rankSources(citations: readonly Citation[]): DatasetSource[] {
  const tally: { source: DatasetSource; count: number }[] = [];
  for (const c of citations) {
    const hit = tally.find((t) => sameSource(t.source, c.source));
    if (hit) hit.count += 1;
    else tally.push({ source: c.source, count: 1 });
  }
  return tally.sort((a, b) => b.count - a.count).map((t) => t.source);
}

function placesOf(citations: readonly Citation[], locale: Locale, extra: readonly string[] = []): string[] {
  const seen = new Set(citations.map((c) => c.place));
  return [
    ...extra.map((label) => (WHERE_KEY[label] ? translate(locale, WHERE_KEY[label]) : label)),
    ...PLACE_ORDER.filter((p) => seen.has(p)).map((p) => translate(locale, PLACE_KEY[p])),
  ];
}

function findEntry(source: DatasetSource): CatalogEntry | undefined {
  const text = `${source.provider} ${source.dataset}`;
  return CATALOG.find((entry) => entry.match.test(text));
}

/** `locale` picks the language of the catalogue sentences, the "where you see it" labels and the live notes. */
export function buildRegistry(fields: readonly LoadedField[], locale: Locale = "en"): Registry {
  const citations = collect(fields);
  const byEntry = new Map<string, Citation[]>();
  const unmatched: Citation[] = [];
  for (const c of citations) {
    const entry = findEntry(c.source);
    if (!entry) {
      unmatched.push(c);
      continue;
    }
    const bucket = byEntry.get(entry.key);
    if (bucket) bucket.push(c);
    else byEntry.set(entry.key, [c]);
  }

  const all: ResolvedDataset[] = [];
  for (const entry of CATALOG) {
    const cited = byEntry.get(entry.key) ?? [];
    const ranked = rankSources(cited);
    const source = ranked[0] ?? entry.fallback;
    if (!source || (cited.length === 0 && entry.show === "cited")) continue;
    all.push({
      key: entry.key,
      group: entry.group,
      short: entry.short,
      kind: catalogText(locale, entry.key, "kind", entry.kind),
      measures: catalogText(locale, entry.key, "measures", entry.measures),
      use: catalogText(locale, entry.key, "use", entry.use),
      credit: entry.credit,
      scope: entry.scope,
      live: entry.live
        ? { ...entry.live, note: entry.live.note ? catalogText(locale, entry.key, "note", entry.live.note) : undefined }
        : undefined,
      source,
      fromData: ranked.length > 0,
      variants: ranked.slice(1),
      places: placesOf(cited, locale, entry.where),
      uncited: cited.length === 0 && entry.scope === "field",
      // Site-side items (a picture, an address search) have a date, not a record to draw on the timeline.
      span: entry.scope === "site" ? null : parseYears(source.years),
      ground: parseGround(source.resolution),
    });
  }

  const groups: Record<DatasetGroup, ResolvedDataset[]> = { nasa: [], usda: [], other: [] };
  for (const group of GROUP_ORDER) groups[group] = all.filter((d) => d.group === group);

  // Guides and references: cited in the field files, not in the catalogue.
  const references: Reference[] = [];
  for (const source of rankSources(unmatched)) {
    if (references.some((r) => r.source.dataset === source.dataset && r.source.url === source.url)) continue;
    const same = unmatched.filter((c) => c.source.dataset === source.dataset && c.source.url === source.url);
    references.push({ source, places: placesOf(same, locale) });
  }
  references.sort((a, b) => a.source.dataset.localeCompare(b.source.dataset, "en"));

  // Scale for the "years covered" tracks: from the first year of the NASA field record to the
  // latest year any dataset reaches. Records that start earlier are clipped at the left edge.
  const nasaSpans = groups.nasa.filter((d) => d.fromData && d.span).map((d) => d.span as YearSpan);
  const spans = all.filter((d) => d.span).map((d) => d.span as YearSpan);
  const ends = spans.map((s) => s.end ?? s.start);
  const scaleSpans = nasaSpans.length > 0 ? nasaSpans : spans;
  const axis =
    scaleSpans.length > 0 && ends.length > 0
      ? { min: Math.min(...scaleSpans.map((s) => s.start)), max: Math.max(...ends) }
      : null;
  const nasaEnds = nasaSpans.map((s) => s.end ?? s.start);
  const nasaRecordYears =
    nasaSpans.length > 0 ? Math.max(...nasaEnds) - Math.min(...nasaSpans.map((s) => s.start)) : null;

  return { groups, all, references, axis: axis && axis.max > axis.min ? axis : null, nasaRecordYears };
}
