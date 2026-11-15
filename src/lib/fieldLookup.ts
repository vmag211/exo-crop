// Server-only field lookup behind /api/geocode, /api/field and /api/fields. Server-only by convention:
// it reads data/ and calls public services, so import it only from route handlers and server code.
//
// What it does: turn a point (or a USDA field id, or a box on the map) into the small "field" the welcome
// search shows: an id the app can open, a county or place name, an outline and, where a service has one, the
// acreage and the crops of the last few years. It never runs the full analysis (that is loadField).
//
// Order for a point: a frozen demo field within 2 km, then a USDA Crop Sequence Boundary (Minnesota only),
// then a plain point with the place name from reverse geocoding. Every outline says what it is: "csb" is a
// real USDA field boundary, "point" is a square drawn only to mark the spot.
//
// Every external call goes through the cached helpers below, which wrap the fetchers in src/lib/live/sources
// (each of those carries its own source URL). Nothing here is invented: where a service has nothing, the
// field simply has no acreage or crop history, and the outline note says why.

import { cacheLife } from "next/cache";

import { approximateOutline } from "@/components/shared/geo/projection";
import { loadField, loadFieldIndex, type LoadedField } from "@/lib/content";
import { liveFieldId } from "@/lib/fieldId";
import { regionFor } from "@/lib/regions";
import {
  CSB_COVERAGE,
  csbAtPoint,
  csbById,
  csbInBbox,
  fetchCdlHistory,
  geocodeAny,
  reversePlace,
  type CdlYear,
  type CsbHit,
  type Fetched,
  type GeocodeResult,
  type Place,
  type PlaceResult,
} from "@/lib/live/sources";
import type { FieldSummary, Source } from "@/lib/types";

// ---------------------------------------------------------------------------
// Types

type Ring = [number, number][];

/** An index item plus the optional keys other parts of the build may add to it. */
export type FrozenSummary = FieldSummary & {
  acres?: number;
  region?: string;
  country?: string;
  admin?: string;
  currentCrop?: string;
};
export type FrozenMatch = FrozenSummary & { distanceKm: number };

/** What /api/field, /api/fields answer with. The client mirrors this as CsbField in components/shared/routes.ts. */
export type CsbFieldResponse = {
  /** A 15-digit USDA id when the boundary came from USDA; otherwise a stable key (the field id), never shown as a USDA id. */
  csbid: string;
  acres?: number;
  county: string;
  outline: { type: "Polygon"; coordinates: Ring[] };
  cropHistory?: { year: number; crop: string }[];
  /** The id the app opens: a frozen slug, or liveFieldId(lat, lon). */
  fieldId: string;
  lat: number;
  lon: number;
  outlineKind: "csb" | "point";
  outlineNote?: string;
  region?: string;
  country?: string;
  admin?: string;
  frozen?: boolean;
  source?: Source;
};

export type LookupFailure = { ok: false; status: 400 | 404 | 502; code: string; message: string };
export type LookupOutcome = { ok: true; field: CsbFieldResponse; cacheable: boolean } | LookupFailure;

// ---------------------------------------------------------------------------
// Words (one place, so the routes and the client agree)

const NO_BOUNDARY = "No field boundary is on file here, so this square only marks the point we analysed.";
const BOUNDARY_DOWN = "The USDA field boundary service did not answer, so this square only marks the point we analysed.";
const FROZEN_APPROX = "Approximate outline drawn from the field's acreage.";
const NOT_LAND = "That point looks like open water. Pick a spot on land.";

/** Share of an 8 s budget given to each stage, in ms. Stages that run alone get what is left. */
const CSB_STAGE_MS = 3500;
const REST_AFTER_CSB_MS = 4400;
const REST_ALONE_MS = 7500;
const BY_ID_MS = 6500;
const BBOX_MS = 6500;

// ---------------------------------------------------------------------------
// Small geometry helpers

const rad = (deg: number) => (deg * Math.PI) / 180;

function haversineKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const dLat = rad(bLat - aLat);
  const dLon = rad(bLon - aLon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function pointInRing(lon: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Area centroid of a closed ring (planar, in degrees: fine at the size of a field). */
function ringCentroid(ring: Ring): { lat: number; lon: number } {
  const x0 = ring[0][0];
  const y0 = ring[0][1];
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const x1 = ring[i][0] - x0;
    const y1 = ring[i][1] - y0;
    const x2 = ring[i + 1][0] - x0;
    const y2 = ring[i + 1][1] - y0;
    const cross = x1 * y2 - x2 * y1;
    area2 += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  if (Math.abs(area2) < 1e-18) {
    const pts = ring.slice(0, -1);
    return { lon: pts.reduce((s, p) => s + p[0], 0) / pts.length, lat: pts.reduce((s, p) => s + p[1], 0) / pts.length };
  }
  return { lon: x0 + cx / (3 * area2), lat: y0 + cy / (3 * area2) };
}

const round = (x: number, places: number) => {
  const k = 10 ** places;
  return Math.round(x * k) / k;
};

/** A point label for a place that no service could name: "34.980° N, 80.470° W". */
function coordinateLabel(lat: number, lon: number): string {
  return `${Math.abs(lat).toFixed(3)}° ${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(3)}° ${lon >= 0 ? "E" : "W"}`;
}

// ---------------------------------------------------------------------------
// Time budgets (no clocks: each stage has its own limit)

/** Resolves with the promise's value, or null after `ms`. A late answer is dropped, never an unhandled rejection. */
function withBudget<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/** True when a failed fetch reason means the service itself was down or slow (so the miss must not be remembered long). */
function isTransient(reason: string): boolean {
  return /did not answer|answered with|could not be reached|could not be read/i.test(reason);
}

// ---------------------------------------------------------------------------
// Cached upstream lookups. Route handlers are dynamic, so each expensive call sits in a small "use cache"
// helper. A good answer, or a definite "nothing here", is remembered for days; a service that was down or slow
// is remembered only for seconds, so the next try asks again. Arguments are rounded so nearby asks share an entry.

/** Search text to points (US Census, Open-Meteo places). */
export async function geocodeCached(q: string): Promise<GeocodeResult> {
  "use cache";
  const result = await geocodeAny(q);
  if (result.failed.length > 0) cacheLife("seconds");
  else cacheLife("days");
  return result;
}

/** Reverse geocode (US Census, OpenStreetMap Nominatim). */
export async function placeCached(lat: number, lon: number): Promise<PlaceResult> {
  "use cache";
  const result = await reversePlace(lat, lon);
  if (!result.ok && !result.notLand) cacheLife("seconds");
  else cacheLife("days");
  return result;
}

/** USDA field boundary at a point. */
export async function csbPointCached(lat: number, lon: number): Promise<Fetched<CsbHit>> {
  "use cache";
  const result = await csbAtPoint(lat, lon);
  if (!result.ok && isTransient(result.reason)) cacheLife("seconds");
  else cacheLife("days");
  return result;
}

/** USDA field boundary by its 15-digit id. */
export async function csbIdCached(csbid: string): Promise<Fetched<CsbHit>> {
  "use cache";
  const result = await csbById(csbid);
  if (!result.ok && isTransient(result.reason)) cacheLife("seconds");
  else cacheLife("days");
  return result;
}

/** USDA field boundaries in a box. */
export async function csbBoxCached(w: number, s: number, e: number, n: number, limit: number): Promise<Fetched<CsbHit[]>> {
  "use cache";
  const result = await csbInBbox(w, s, e, n, limit);
  if (!result.ok && isTransient(result.reason)) cacheLife("seconds");
  else cacheLife("days");
  return result;
}

/**
 * The crop at a point for the last five seasons (USDA CropScape). Slow, so callers race it against a budget:
 * the cached call carries on and answers the next ask for the same spot.
 */
export async function cdlCached(lat: number, lon: number): Promise<Fetched<CdlYear[]>> {
  "use cache";
  // 2021 to 2025: the five newest Cropland Data Layer seasons published by Nov 2026.
  const result = await fetchCdlHistory(lat, lon, 2021, 2025);
  if (!result.ok && isTransient(result.reason)) cacheLife("seconds");
  else cacheLife("days");
  return result;
}

// ---------------------------------------------------------------------------
// Frozen fields (the offline demo set)

function summaryOf(field: LoadedField): FrozenSummary {
  return {
    id: field.id,
    name: field.name,
    county: field.county,
    lat: field.lat,
    lon: field.lon,
    rotationLabel: field.rotation?.label ?? "",
    ...(typeof field.acres === "number" ? { acres: field.acres } : {}),
  };
}

/** Every frozen field: the index, plus Choluteca when the index does not list it yet. */
async function frozenSummaries(): Promise<FrozenSummary[]> {
  const out: FrozenSummary[] = [...(await loadFieldIndex())];
  if (!out.some((f) => f.id === "choluteca")) {
    try {
      const choluteca = await loadField("choluteca");
      if (choluteca) out.push(summaryOf(choluteca));
    } catch {
      /* an unreadable file is simply not offered */
    }
  }
  return out.filter((f) => Number.isFinite(f.lat) && Number.isFinite(f.lon));
}

/** The nearest frozen field within `maxKm` (haversine), or null. */
export async function nearestFrozen(lat: number, lon: number, maxKm = 2): Promise<FrozenMatch | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  let best: FrozenMatch | null = null;
  for (const f of await frozenSummaries()) {
    const distanceKm = haversineKm(lat, lon, f.lat, f.lon);
    if (distanceKm <= maxKm && (!best || distanceKm < best.distanceKm)) best = { ...f, distanceKm };
  }
  return best;
}

/** A frozen field by its slug, as a match at distance 0; null when there is no such field. */
export async function frozenById(id: string): Promise<FrozenMatch | null> {
  const hit = (await frozenSummaries()).find((f) => f.id === id);
  return hit ? { ...hit, distanceKm: 0 } : null;
}

/** Words an address or a place name carries that say nothing about which field is meant. */
const COMMON_QUERY_WORDS = new Set([
  "the", "and", "for", "near", "farm", "farms", "field", "fields", "county", "parish", "city", "town", "village",
  "street", "road", "avenue", "drive", "lane", "highway", "route", "boulevard", "court", "place", "way",
  "north", "south", "east", "west", "united", "states", "state", "america", "american",
]);

const DIRECTION_WORDS = new Set(["north", "south", "east", "west"]);

/** Lower case, accents removed, anything that is not a letter or digit turned into a space. */
const plainText = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * The frozen example fields a search text names, for when the place services cannot be reached (the demo
 * laptop on bad wifi): the whole text begins a word in a field's name, county, department or state, or
 * country; or a word of 3 or more letters (not a common address word) is one of those words. Whole matches rank
 * first, then the fields that match the most words. At most six; never a place that is not one of ours.
 */
export async function frozenMatchesForQuery(q: string): Promise<{ label: string; lat: number; lon: number }[]> {
  const whole = plainText(q);
  if (whole.length < 2) return [];
  const tokens = whole.split(" ");
  const words = [...new Set(tokens.filter((w) => w.length >= 3 && /[a-z]/.test(w) && !COMMON_QUERY_WORDS.has(w)))];
  // "South Carolina" must not find "North Carolina": a direction in the text has to be one of the field's own place words.
  const directions = tokens.filter((w) => DIRECTION_WORDS.has(w));
  const scored: { f: FrozenSummary; score: number }[] = [];
  for (const f of await frozenSummaries()) {
    const place = frozenPlace(f);
    const hay = plainText([f.name, f.county, place.admin ?? "", place.country ?? ""].join(" "));
    const hayWords = new Set(hay.split(" "));
    const hits = words.filter((w) => hayWords.has(w)).length;
    // The whole text starts at a word of the field's place words ("union co" yes, "co" alone no).
    const wholeHit = whole.length >= 3 ? ` ${hay}`.includes(` ${whole}`) : hayWords.has(whole);
    if (!wholeHit && (hits === 0 || !directions.every((d) => hayWords.has(d)))) continue;
    scored.push({ f, score: (wholeHit ? 100 : 0) + hits });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 6).map(({ f }) => ({
    label: `${f.name}, ${f.county} (example field, works offline)`,
    lat: f.lat,
    lon: f.lon,
  }));
}

/** Every frozen field inside a box. */
async function frozenInBox(w: number, s: number, e: number, n: number): Promise<FrozenMatch[]> {
  return (await frozenSummaries())
    .filter((f) => f.lon >= w && f.lon <= e && f.lat >= s && f.lat <= n)
    .map((f) => ({ ...f, distanceKm: 0 }));
}

type FrozenDetail = {
  acres?: number;
  cropHistory?: { year: number; crop: string }[];
  outline?: { coordinates: Ring[]; csbid?: string };
};

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** One ring of [lon, lat] numbers, closed; null when it is not a usable ring. */
function asRing(raw: unknown): Ring | null {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  const ring: Ring = [];
  for (const p of raw) {
    if (!Array.isArray(p) || !isNum(p[0]) || !isNum(p[1])) return null;
    ring.push([p[0], p[1]]);
  }
  const a = ring[0];
  const b = ring[ring.length - 1];
  if (a[0] !== b[0] || a[1] !== b[1]) ring.push([a[0], a[1]]);
  return ring.length >= 4 ? ring : null;
}

/**
 * The `_meta.outline` of a frozen field file. Accepts a GeoJSON Polygon, a Feature, `{ csbid, coordinates }`,
 * a list of rings or a single ring: whatever the pipeline wrote, as long as it holds a real ring.
 */
function readFrozenOutline(raw: unknown): FrozenDetail["outline"] {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as { geometry?: unknown; coordinates?: unknown; ring?: unknown; csbid?: unknown; type?: unknown };
  if (!Array.isArray(raw) && obj.geometry && typeof obj.geometry === "object") return readFrozenOutline(obj.geometry);
  const csbid = typeof obj.csbid === "string" && /^\d{15}$/.test(obj.csbid) ? obj.csbid : undefined;
  const body: unknown = Array.isArray(raw) ? raw : (obj.coordinates ?? obj.ring);
  if (!Array.isArray(body) || body.length === 0) return undefined;
  const first: unknown = body[0];
  if (Array.isArray(first) && isNum(first[0])) {
    const ring = asRing(body);
    return ring ? { coordinates: [ring], csbid } : undefined;
  }
  // A MultiPolygon nests one level deeper: take its first polygon.
  const rings = obj.type === "MultiPolygon" && Array.isArray(first) ? first : body;
  const out = (rings as unknown[]).map(asRing).filter((r): r is Ring => r !== null);
  return out.length > 0 ? { coordinates: out, csbid } : undefined;
}

async function frozenDetail(id: string): Promise<FrozenDetail> {
  let file: LoadedField | null;
  try {
    file = await loadField(id);
  } catch {
    return {};
  }
  if (!file) return {};
  const meta = file._meta as { outline?: unknown; cropHistoryNote?: unknown } | undefined;
  // A history the file itself calls "assumed" (the USDA map does not cover Honduras) is not a record: leave it out.
  const assumed = typeof meta?.cropHistoryNote === "string" && meta.cropHistoryNote.trim() !== "";
  const history = (file.cropHistory ?? []).filter((h) => isNum(h?.year) && typeof h?.crop === "string" && h.crop !== "");
  return {
    acres: isNum(file.acres) && file.acres > 0 ? file.acres : undefined,
    cropHistory: !assumed && history.length > 0 ? history : undefined,
    outline: readFrozenOutline(meta?.outline),
  };
}

// ---------------------------------------------------------------------------
// Place facts for frozen fields and USDA states

/**
 * Region, country and admin area for a frozen field. The index item's own keys come first, then what the
 * county names. The region is always filled (regionFor, from the field's own point), so a field from any
 * route carries one. "choluteca" is the one demo field's region and never comes from regionFor.
 */
function frozenPlace(m: FrozenSummary): { region: string; country?: string; admin?: string } {
  const tail = m.county.split(",").pop()?.trim() ?? "";
  let region = m.region;
  let country = m.country;
  let admin = m.admin;
  if (m.id === "choluteca") {
    region ??= "choluteca";
    country ??= "Honduras";
    admin ??= "Choluteca";
  } else if (tail === "Honduras") {
    country ??= "Honduras";
  } else if (tail === "NC") {
    region ??= "piedmont";
    country ??= "United States";
    admin ??= "North Carolina";
  }
  region ??= regionFor(m.lat, m.lon, country ?? null);
  return { region, country, admin };
}

// State FIPS code -> [postal code, name]. USDA CSB rows carry STATEFIPS.
// Source: https://www.census.gov/library/reference/code-lists/ansi.html
const STATES: Record<string, [string, string]> = Object.fromEntries(
  (
    "01AL Alabama|02AK Alaska|04AZ Arizona|05AR Arkansas|06CA California|08CO Colorado|09CT Connecticut|10DE Delaware|" +
    "11DC District of Columbia|12FL Florida|13GA Georgia|15HI Hawaii|16ID Idaho|17IL Illinois|18IN Indiana|19IA Iowa|" +
    "20KS Kansas|21KY Kentucky|22LA Louisiana|23ME Maine|24MD Maryland|25MA Massachusetts|26MI Michigan|27MN Minnesota|" +
    "28MS Mississippi|29MO Missouri|30MT Montana|31NE Nebraska|32NV Nevada|33NH New Hampshire|34NJ New Jersey|" +
    "35NM New Mexico|36NY New York|37NC North Carolina|38ND North Dakota|39OH Ohio|40OK Oklahoma|41OR Oregon|" +
    "42PA Pennsylvania|44RI Rhode Island|45SC South Carolina|46SD South Dakota|47TN Tennessee|48TX Texas|49UT Utah|" +
    "50VT Vermont|51VA Virginia|53WA Washington|54WV West Virginia|55WI Wisconsin|56WY Wyoming"
  )
    .split("|")
    .map((row) => [row.slice(0, 2), [row.slice(2, 4), row.slice(5)] as [string, string]]),
);

/** "Renville" in Minnesota -> "Renville County, MN". */
function countyLabel(hit: CsbHit): { county: string; admin?: string } {
  const state = hit.stateFips ? STATES[hit.stateFips] : undefined;
  const name = hit.county ? (/\b(county|parish|borough)\b/i.test(hit.county) ? hit.county : `${hit.county} County`) : null;
  if (name && state) return { county: `${name}, ${state[0]}`, admin: state[1] };
  if (name) return { county: name, admin: state?.[1] };
  return { county: state ? state[1] : "United States", admin: state?.[1] };
}

// CSB_SOURCE is the USDA CSB Source object. The fetchers keep it private; a call that fails before any network
// use (an empty id) hands it back.
let csbSource: Promise<Source> | null = null;
function csbSourceOnce(): Promise<Source> {
  csbSource ??= csbById("").then((r) => r.source);
  return csbSource;
}

// ---------------------------------------------------------------------------
// toCsbField: the one place the response shape is built

export type Site =
  | {
      kind: "frozen";
      match: FrozenSummary;
      detail: FrozenDetail;
      /** The source of a boundary the frozen file carries (CSB), when `detail.outline` is set. */
      source?: Source;
      withHistory: boolean;
    }
  | {
      kind: "csb";
      hit: CsbHit;
      source: Source;
      /** The point the grower chose, when there was one: used to anchor the field if its centre falls outside it. */
      near?: { lat: number; lon: number };
      /** Overrides the live id (a lookup by live id keeps the id it was asked with). */
      fieldId?: string;
      /** The frozen field whose point lies inside this boundary: the same field, so it keeps the frozen slug. */
      frozen?: FrozenSummary;
      withHistory: boolean;
    }
  | {
      kind: "point";
      lat: number;
      lon: number;
      place?: Place | null;
      cropHistory?: { year: number; crop: string }[];
      /** Why there is no boundary; defaults to "No field boundary is on file here". */
      note?: string;
      fieldId?: string;
    };

/** The field's anchor point: the centre of its boundary when that lies inside it, else a point that does. */
function anchorFor(hit: CsbHit, near?: { lat: number; lon: number }): { lat: number; lon: number } {
  const centroid = ringCentroid(hit.ring);
  if (pointInRing(centroid.lon, centroid.lat, hit.ring)) return centroid;
  if (near && pointInRing(near.lon, near.lat, hit.ring)) return near;
  if (pointInRing(hit.center.lon, hit.center.lat, hit.ring)) return hit.center;
  return centroid;
}

export function toCsbField(site: Site): CsbFieldResponse {
  if (site.kind === "frozen") {
    const { match, detail } = site;
    const acres = detail.acres ?? match.acres;
    const outline = detail.outline;
    const geo = frozenPlace(match);
    const base = {
      acres,
      county: match.county,
      fieldId: match.id,
      lat: match.lat,
      lon: match.lon,
      ...geo,
      frozen: true as const,
      ...(site.withHistory && detail.cropHistory ? { cropHistory: detail.cropHistory } : {}),
    };
    if (outline) {
      return {
        ...base,
        csbid: outline.csbid ?? match.id,
        outline: { type: "Polygon", coordinates: outline.coordinates },
        outlineKind: "csb",
        ...(site.source ? { source: site.source } : {}),
      };
    }
    return {
      ...base,
      csbid: match.id,
      outline: { type: "Polygon", coordinates: approximateOutline(match.lat, match.lon, acres ?? 40) },
      outlineKind: "point",
      outlineNote: FROZEN_APPROX,
    };
  }

  if (site.kind === "csb") {
    const { hit } = site;
    const anchor = anchorFor(hit, site.near);
    const lat = round(anchor.lat, 6);
    const lon = round(anchor.lon, 6);
    const place = countyLabel(hit);
    const fieldId = site.frozen?.id ?? site.fieldId ?? liveFieldId(lat, lon) ?? hit.csbid;
    return {
      csbid: hit.csbid,
      ...(hit.acres !== null ? { acres: hit.acres } : {}),
      county: place.county,
      outline: { type: "Polygon", coordinates: [hit.ring] },
      ...(site.withHistory && hit.cropHistory.length > 0 ? { cropHistory: hit.cropHistory } : {}),
      fieldId,
      lat,
      lon,
      outlineKind: "csb",
      ...(hit.distanceM !== undefined
        ? { outlineNote: `The nearest USDA field boundary, about ${hit.distanceM} m from the point you chose.` }
        : {}),
      // CSB boundaries are US only; a frozen field inside one keeps the region its index item names.
      region: site.frozen?.region ?? regionFor(lat, lon, "US"),
      country: "United States",
      ...(place.admin ? { admin: place.admin } : {}),
      ...(site.frozen ? { frozen: true } : {}),
      source: site.source,
    };
  }

  const lat = round(site.lat, 6);
  const lon = round(site.lon, 6);
  const fieldId = site.fieldId ?? liveFieldId(lat, lon) ?? "p-0-0";
  const place = site.place;
  return {
    // No boundary, so no USDA id: the field id is the key (the UI never shows it as a USDA id).
    csbid: fieldId,
    county: place?.display ?? coordinateLabel(lat, lon),
    outline: { type: "Polygon", coordinates: approximateOutline(lat, lon, 40) },
    ...(site.cropHistory && site.cropHistory.length > 0 ? { cropHistory: site.cropHistory } : {}),
    fieldId,
    lat,
    lon,
    outlineKind: "point",
    outlineNote: site.note ?? NO_BOUNDARY,
    region: regionFor(lat, lon, place?.countryCode),
    ...(place?.country ? { country: place.country } : {}),
    ...(place?.admin ? { admin: place.admin } : {}),
  };
}

// ---------------------------------------------------------------------------
// Lookups

async function frozenField(match: FrozenSummary, withHistory: boolean): Promise<CsbFieldResponse> {
  const detail = await frozenDetail(match.id);
  const source = detail.outline ? await csbSourceOnce() : undefined;
  return toCsbField({ kind: "frozen", match, detail, source, withHistory });
}

/** The frozen field whose own point lies inside this boundary: the same field, so it keeps its frozen slug. */
async function frozenInside(hit: CsbHit): Promise<FrozenSummary | undefined> {
  return (await frozenSummaries()).find((f) => pointInRing(f.lon, f.lat, hit.ring));
}

async function csbField(
  hit: CsbHit,
  source: Source,
  opts: { near?: { lat: number; lon: number }; fieldId?: string; withHistory: boolean },
): Promise<CsbFieldResponse> {
  const frozen = await frozenInside(hit);
  return toCsbField({ kind: "csb", hit, source, frozen, ...opts });
}

const inCsbCoverage = (lat: number, lon: number) =>
  lat >= CSB_COVERAGE.south && lat <= CSB_COVERAGE.north && lon >= CSB_COVERAGE.west && lon <= CSB_COVERAGE.east;

/** The box CropScape answers for (the contiguous United States). Same limits as fetchCdlHistory. */
const inCdlBox = (lat: number, lon: number) => lat >= 24 && lat <= 50 && lon >= -125.5 && lon <= -66;

const validPoint = (lat: number, lon: number) =>
  Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

const fail = (status: LookupFailure["status"], code: string, message: string): LookupFailure => ({ ok: false, status, code, message });

/**
 * The field at a point. A frozen field within 2 km wins; then a USDA boundary (Minnesota); else a point field
 * named by reverse geocoding, with the last crops from USDA CropScape when that answers in time.
 * `keepId` is a live id the caller asked for: a field found by it answers to that same id.
 */
export async function lookupByPoint(lat: number, lon: number, opts: { keepId?: string } = {}): Promise<LookupOutcome> {
  if (!validPoint(lat, lon)) return fail(400, "bad_point", "Pass ?lat= and ?lon= as numbers, for example ?lat=34.98&lon=-80.47.");

  const frozen = await nearestFrozen(lat, lon);
  if (frozen) return { ok: true, field: await frozenField(frozen, true), cacheable: true };

  let note: string | undefined;
  const covered = inCsbCoverage(lat, lon);
  if (covered) {
    const found = await withBudget(csbPointCached(round(lat, 5), round(lon, 5)), CSB_STAGE_MS).catch(() => null);
    if (found !== null && found.ok) {
      const field = await csbField(found.data, found.source, { near: { lat, lon }, fieldId: opts.keepId, withHistory: true });
      return { ok: true, field, cacheable: true };
    }
    // Nothing under the point is normal (a road, a farmyard). A service that did not answer is not the same: say so.
    if (found === null || isTransient(found.reason)) note = BOUNDARY_DOWN;
  }

  const restMs = covered ? REST_AFTER_CSB_MS : REST_ALONE_MS;
  const [placeRes, cdlRes] = await Promise.all([
    withBudget(placeCached(round(lat, 4), round(lon, 4)), restMs).catch(() => null),
    inCdlBox(lat, lon)
      ? withBudget(cdlCached(round(lat, 4), round(lon, 4)), restMs - 500).catch(() => null)
      : Promise.resolve(null),
  ]);

  let place: Place | null = null;
  if (placeRes !== null) {
    if (placeRes.ok) place = placeRes.place;
    else if (placeRes.notLand) return fail(404, "not_land", NOT_LAND);
  }

  const cropHistory =
    cdlRes !== null && cdlRes.ok
      ? cdlRes.data.filter((y): y is CdlYear & { crop: string } => y.crop !== null).map((y) => ({ year: y.year, crop: y.crop }))
      : undefined;

  const field = toCsbField({ kind: "point", lat, lon, place, cropHistory, note, fieldId: opts.keepId });
  // A point we could not name is not worth remembering at the CDN: the next ask may do better.
  return { ok: true, field, cacheable: place !== null && note === undefined };
}

/** A USDA field by its 15-digit id. */
export async function lookupByCsbId(csbid: string): Promise<LookupOutcome> {
  if (!/^\d{15}$/.test(csbid)) return fail(400, "bad_id", "A USDA field id has 15 digits.");
  const found = await withBudget(csbIdCached(csbid), BY_ID_MS).catch(() => null);
  if (found === null || (!found.ok && isTransient(found.reason))) {
    return fail(502, "upstream_unavailable", "The USDA field boundary service did not answer. Try again in a moment.");
  }
  if (!found.ok) return fail(404, "field_not_found", "We could not find a USDA field with that id.");
  return { ok: true, field: await csbField(found.data, found.source, { withHistory: true }), cacheable: true };
}

/** A frozen field by its slug. */
export async function lookupByFrozenId(id: string): Promise<LookupOutcome> {
  const match = await frozenById(id);
  if (!match) return fail(404, "field_not_found", "We could not find a field with that id.");
  return { ok: true, field: await frozenField(match, true), cacheable: true };
}

export type BoxBoundaries = "usda" | "none" | "unavailable" | "outside" | "too-large";

/** The widest box (degrees, each side) for which USDA boundaries are asked for. */
const MAX_BOX_DEG = 0.3;
/** At most this many USDA boundaries come back in one answer. */
const MAX_BOUNDARIES = 150;

const floorTo = (x: number, places: number) => Math.floor(x * 10 ** places) / 10 ** places;
const ceilTo = (x: number, places: number) => Math.ceil(x * 10 ** places) / 10 ** places;

/**
 * Fields inside a box: the frozen ones (approximate squares, or their boundary when the file has one), and
 * USDA boundaries when the box touches the covered area and is at most 0.3 degrees a side. The service hands
 * back boundaries in id order, not by distance, so the middle third of the box is asked for on its own first:
 * the field in the middle of the map is then never the one that was cut off.
 */
export async function fieldsInBox(
  w: number,
  s: number,
  e: number,
  n: number,
): Promise<{ fields: CsbFieldResponse[]; boundaries: BoxBoundaries }> {
  const frozen = await frozenInBox(w, s, e, n);

  const touches = e >= CSB_COVERAGE.west && w <= CSB_COVERAGE.east && n >= CSB_COVERAGE.south && s <= CSB_COVERAGE.north;
  let boundaries: BoxBoundaries = touches ? "usda" : "outside";
  const hits: { hit: CsbHit; source: Source }[] = [];

  if (touches && (e - w > MAX_BOX_DEG || n - s > MAX_BOX_DEG)) boundaries = "too-large";
  else if (touches) {
    const cx = (w + e) / 2;
    const cy = (s + n) / 2;
    const dx = (e - w) / 6;
    const dy = (n - s) / 6;
    // Round outwards to about 100 m so near-identical boxes share a cache entry and nothing at the edge is lost.
    const ask = (a: number, b: number, c: number, d: number, limit: number) =>
      withBudget(csbBoxCached(floorTo(a, 3), floorTo(b, 3), ceilTo(c, 3), ceilTo(d, 3), limit), BBOX_MS).catch(() => null);
    const [middle, whole] = await Promise.all([
      ask(cx - dx, cy - dy, cx + dx, cy + dy, 60),
      ask(w, s, e, n, MAX_BOUNDARIES),
    ]);
    const seen = new Set<string>();
    let answered = false;
    let failed = false;
    for (const res of [middle, whole]) {
      if (res === null || (!res.ok && isTransient(res.reason))) {
        failed = true;
        continue;
      }
      answered = true;
      if (!res.ok) continue;
      for (const hit of res.data) {
        if (seen.has(hit.csbid) || hits.length >= MAX_BOUNDARIES) continue;
        seen.add(hit.csbid);
        hits.push({ hit, source: res.source });
      }
    }
    boundaries = hits.length > 0 ? "usda" : answered && !failed ? "none" : failed ? "unavailable" : "none";
  }

  const byId = new Map<string, CsbFieldResponse>();
  for (const { hit, source } of hits) {
    const field = await csbField(hit, source, { withHistory: false });
    byId.set(field.fieldId, field);
  }
  for (const match of frozen) {
    const own = await frozenField(match, false);
    // A USDA boundary that holds this frozen field's point is the same field: keep the real outline.
    const existing = byId.get(match.id);
    if (!existing || own.outlineKind === "csb") byId.set(match.id, own);
  }
  return { fields: [...byId.values()], boundaries };
}
