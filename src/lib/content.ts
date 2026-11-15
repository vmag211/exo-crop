// Cached, server-only wrappers around the data/ loaders in src/lib/data.ts, plus the live analysis for live ids.
// With Cache Components on, file reads must sit behind "use cache" to be part of the static shell,
// so pages import from here rather than from data.ts directly. The data is frozen JSON: it only
// changes when the pipeline rewrites data/, which means a rebuild (or a dev-server restart).
//
// Two kinds of field id share loadField and loadFieldScenarios:
// - frozen slugs ("union-corn"): read from data/, cached for good, no network (the offline demo path);
// - live ids ("p-34980-n80470", see src/lib/fieldId.ts): analysed on demand by src/lib/live/analyze.ts,
//   which caches its own results (a day, or minutes when NASA POWER failed).
//
// Language: the loaders take an optional locale (default English). For Spanish, prose strings are
// swapped for the frozen companions in data/i18n/es/ (src/lib/i18n/data.ts), with English as the
// per-string fallback; a live field's text is translated on demand. Ids and codes never change.

import { cacheLife } from "next/cache";

import { getField, getFieldIndex, getGlossary, getMapLayer, getScenarios } from "@/lib/data";
import { isLiveFieldId, parseLiveFieldId } from "@/lib/fieldId";
import { loadTranslations, localizeData, proseStrings, translateStrings } from "@/lib/i18n/data";
import type { Locale } from "@/lib/i18n/locales";
import { analyzeLivePoint, type LiveAnalysis } from "@/lib/live";
import type { Field, FieldIndex, Glossary, MapLayer, MapLayerId, StrategyScores } from "@/lib/types";
import { MAP_LAYERS } from "@/lib/types";

/**
 * Field file plus the optional `_meta` block the pipeline, the mock generator and the live analyser write.
 * Every key is optional; the first four are the original ones.
 */
export type FieldMeta = {
  mock?: boolean;
  note?: string;
  coarse?: boolean;
  cropHistoryNote?: string;
  /** Analysed on demand from public services for any point (an id from liveFieldId). */
  live?: boolean;
  /** A frozen snapshot of a live analysis, saved in data/fields/ for the offline demo. */
  frozen?: boolean;
  /** Growing region key (see src/lib/regions.ts): "piedmont", "choluteca", "cornbelt", ... */
  region?: string;
  country?: string;
  /** ISO 3166-1 alpha-2, upper case. */
  countryCode?: string;
  /** State, department or province. */
  admin?: string;
  /** Dataset names of the services that had nothing for this place. */
  sourcesUnavailable?: string[];
  /** ISO time the live analysis was made. */
  fetchedAt?: string;
  /** ISO time a live analysis was frozen into data/. */
  frozenAt?: string;
  /** A frozen field whose name had its crop word corrected to the crop the analysis found (scripts/freeze-fields.mjs). */
  nameAdjusted?: { from: string; to: string };
  /** The crop history is the region's typical rotation, not a record of this field. */
  cropHistoryAssumed?: boolean;
  /** Bare months seen by satellite greenness, or modelled from the usual crop calendar. */
  bareMonthsBasis?: "satellite" | "crop-calendar";
  /** Months the region's crop calendar is moved later in the year (southern hemisphere, other rainy seasons). */
  seasonShiftMonths?: number;
  /** US: inches, degrees F and pounds; metric: mm and degrees C. */
  units?: "us" | "metric";
  /** USDA Crop Sequence Boundaries id of the field polygon, when the point sits in one. */
  csbid?: string;
  /** The field polygon, GeoJSON [lon, lat]. */
  outline?: { type: "Polygon"; coordinates: [number, number][][] };
};
export type LoadedField = Field & { _meta?: FieldMeta };

export async function loadFieldIndex(locale: Locale = "en"): Promise<FieldIndex> {
  "use cache";
  cacheLife("max");
  return localizeData((await getFieldIndex()) ?? [], await loadTranslations("fields/index.json", locale));
}

/** A frozen field from data/fields/<id>.json. Cached for good: the file only changes with a rebuild. */
async function loadFrozenField(id: string, locale: Locale): Promise<LoadedField | null> {
  "use cache";
  cacheLife("max");
  const field = await getField(id);
  return field ? localizeData(field, await loadTranslations(`fields/${id}.json`, locale)) : null;
}

/** A live analysis in another language: its prose strings translated (cached), English where that fails. */
async function localizeLive(field: LoadedField, locale: Locale): Promise<LoadedField> {
  if (locale === "en") return field;
  try {
    return localizeData(field, await translateStrings(proseStrings(field), locale));
  } catch {
    return field;
  }
}

// A field page asks for the same live field several times at once (the rail, the metadata, the views, the
// scenarios), before the first analysis has finished and been cached. Share the one analysis in flight so the
// public services are called once, not four times (Nominatim allows one request a second).
const analysesInFlight = new Map<string, Promise<LiveAnalysis | null>>();

/**
 * The live analysis behind a live field id (the point is in the id). Not cached here: analyzeLivePoint caches
 * itself. A failure must never crash a page: it is logged and the page shows not-found.
 */
function loadLive(id: string): Promise<LiveAnalysis | null> {
  const point = parseLiveFieldId(id);
  if (!point) return Promise.resolve(null);
  const pending = analysesInFlight.get(id);
  if (pending) return pending;
  const run = (async () => {
    try {
      return await analyzeLivePoint(point.lat, point.lon);
    } catch (err) {
      console.error(`[live] analysis of ${id} failed:`, err);
      return null;
    } finally {
      analysesInFlight.delete(id);
    }
  })();
  analysesInFlight.set(id, run);
  return run;
}

/**
 * One field by id: a frozen slug or a live id. Unknown or malformed ids give null.
 * No "use cache" on this function itself: an explicit cacheLife("max") out here would freeze live results forever.
 */
export async function loadField(id: string, locale: Locale = "en"): Promise<LoadedField | null> {
  if (isLiveFieldId(id)) {
    const field = (await loadLive(id))?.field ?? null;
    return field ? localizeLive(field, locale) : null;
  }
  return loadFrozenField(id, locale);
}

export async function loadGlossary(locale: Locale = "en"): Promise<Glossary> {
  "use cache";
  cacheLife("max");
  return localizeData((await getGlossary()) ?? {}, await loadTranslations("glossary.json", locale));
}

export type LoadedMapLayer = MapLayer & { title?: string; unit?: string };

/** All four map layers; a missing file is simply absent from the record. */
export async function loadMapLayers(locale: Locale = "en"): Promise<Partial<Record<MapLayerId, LoadedMapLayer>>> {
  "use cache";
  cacheLife("max");
  const entries = await Promise.all(
    MAP_LAYERS.map(async (id) => {
      const layer = await getMapLayer(id);
      return [id, layer ? localizeData(layer, await loadTranslations(`maps/${id}.json`, locale)) : null] as const;
    }),
  );
  const out: Partial<Record<MapLayerId, LoadedMapLayer>> = {};
  for (const [id, layer] of entries) if (layer) out[id] = layer;
  return out;
}

/** One field's slice of data/scenarios.json: scenarioKey -> strategyId -> scores. */
export type FieldScenarios = Record<string, Record<string, StrategyScores>>;

/** The frozen scenarios file's slice for one field. Cached for good, like the field files. */
async function loadFrozenScenarios(fieldId: string): Promise<FieldScenarios> {
  "use cache";
  cacheLife("max");
  const all = (await getScenarios()) ?? {};
  const out: FieldScenarios = {};
  for (const [key, byField] of Object.entries(all)) {
    if (byField[fieldId]) out[key] = byField[fieldId];
  }
  return out;
}

/** The nine climate scenarios for a field: frozen ids from data/scenarios.json, live ids from the live analysis. */
export async function loadFieldScenarios(fieldId: string): Promise<FieldScenarios> {
  if (isLiveFieldId(fieldId)) return (await loadLive(fieldId))?.scenarios ?? {};
  return loadFrozenScenarios(fieldId);
}
