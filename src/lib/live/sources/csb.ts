// USDA NASS Crop Sequence Boundaries (CSB): field polygons with their crop history, 2017 to 2024.
//
// USDA publishes CSB only as a national download
// (https://www.nass.usda.gov/Research_and_Science/Crop-Sequence-Boundaries/index.php).
// The only public query service found (ArcGIS Online search, 2026-11-14) is a CSB 2024 copy published by an
// ArcGIS Online user account:
// https://services3.arcgis.com/g6eV2CrSSwCZj8Mc/arcgis/rest/services/NASS_Crop_Sequence_Boundaries_2024/FeatureServer/0.
// It holds 477,416 polygons, 477,079 of them in Minnesota (STATEFIPS 27).
// Fields: CSBID (15 chars), CSBACRES, CDL2017..CDL2024 (CDL codes), STATEFIPS, CNTY (county name), CNTYFIPS.

import type { Source } from "../../types";
import { SourceError, fetchJson, settle, unavailable, validPoint, type Fetched } from "./http";
import { cdlCropName } from "./cdlCodes";

export type CsbHit = {
  /** 15-digit USDA field boundary id. */
  csbid: string;
  /** Field area, acres (CSBACRES). */
  acres: number | null;
  county: string | null;
  stateFips: string | null;
  /** Outer ring of the largest polygon, [lon, lat], closed. */
  ring: [number, number][];
  /** Mean of the ring's points. */
  center: { lat: number; lon: number };
  /** Crop in each year from CDL2017 to CDL2024; years the satellite saw no crop (or a non-crop class) are left out. */
  cropHistory: { year: number; crop: string }[];
  /** Set only when the point was not inside any polygon: how far (metres) the nearest field boundary is. */
  distanceM?: number;
};

/** Minnesota, the state this service covers almost completely (a rough box; the query decides the rest). */
export const CSB_COVERAGE = { west: -97.3, south: 43.4, east: -89.4, north: 49.4 };

const SERVICE =
  "https://services3.arcgis.com/g6eV2CrSSwCZj8Mc/arcgis/rest/services/NASS_Crop_Sequence_Boundaries_2024/FeatureServer/0/query";

const OUT_FIELDS = "CSBID,CSBACRES,CNTY,STATEFIPS,CDL2017,CDL2018,CDL2019,CDL2020,CDL2021,CDL2022,CDL2023,CDL2024";
const CDL_YEARS = [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024] as const;
const OUTSIDE = "USDA field boundaries are only available for Minnesota here.";
/** Snap distance for a point that falls in a gap between polygons (roads, farmsteads): about one 30 m CDL cell. */
const SNAP_M = 30;

const SOURCE: Source = {
  dataset: "USDA NASS Crop Sequence Boundaries 2024 (Minnesota, ArcGIS Online copy)",
  provider: "USDA",
  years: "2017–2024",
  resolution: "field polygons",
  url: "https://www.nass.usda.gov/Research_and_Science/Crop-Sequence-Boundaries/index.php",
};

const inCoverage = (lat: number, lon: number) =>
  lat >= CSB_COVERAGE.south && lat <= CSB_COVERAGE.north && lon >= CSB_COVERAGE.west && lon <= CSB_COVERAGE.east;

// ---- GeoJSON parsing ----

type Ring = [number, number][];
type Poly = { outer: Ring; holes: Ring[] };
type Feature = { properties?: Record<string, unknown> | null; geometry?: { type?: string; coordinates?: unknown } | null };

function asRing(raw: unknown): Ring | null {
  if (!Array.isArray(raw) || raw.length < 4) return null;
  const ring: Ring = [];
  for (const p of raw) {
    if (!Array.isArray(p) || typeof p[0] !== "number" || typeof p[1] !== "number") return null;
    ring.push([p[0], p[1]]);
  }
  const a = ring[0];
  const b = ring[ring.length - 1];
  if (a[0] !== b[0] || a[1] !== b[1]) ring.push([a[0], a[1]]);
  return ring;
}

function polygonsOf(geometry: Feature["geometry"]): Poly[] {
  if (!geometry || !Array.isArray(geometry.coordinates)) return [];
  const toPoly = (rings: unknown): Poly | null => {
    if (!Array.isArray(rings) || rings.length === 0) return null;
    const outer = asRing(rings[0]);
    if (!outer) return null;
    const holes = rings.slice(1).map(asRing).filter((r): r is Ring => r !== null);
    return { outer, holes };
  };
  if (geometry.type === "Polygon") {
    const p = toPoly(geometry.coordinates);
    return p ? [p] : [];
  }
  if (geometry.type === "MultiPolygon") {
    return geometry.coordinates.map(toPoly).filter((p): p is Poly => p !== null);
  }
  return [];
}

/** Planar area of a ring in square degrees; only used to rank polygons against each other. */
function ringArea(ring: Ring): number {
  let s = 0;
  for (let i = 0; i < ring.length - 1; i++) s += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return Math.abs(s) / 2;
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

function pointInPoly(lon: number, lat: number, poly: Poly): boolean {
  return pointInRing(lon, lat, poly.outer) && !poly.holes.some((h) => pointInRing(lon, lat, h));
}

/** Metres from a point to the nearest edge of a ring (local flat-earth approximation, fine at tens of metres). */
function distanceToRingM(lon: number, lat: number, ring: Ring): number {
  const kx = 111320 * Math.cos((lat * Math.PI) / 180);
  const ky = 110574;
  let best = Infinity;
  for (let i = 0; i < ring.length - 1; i++) {
    const ax = (ring[i][0] - lon) * kx;
    const ay = (ring[i][1] - lat) * ky;
    const bx = (ring[i + 1][0] - lon) * kx;
    const by = (ring[i + 1][1] - lat) * ky;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

function toHit(feature: Feature): CsbHit | null {
  const props = feature.properties ?? {};
  const csbid = typeof props.CSBID === "string" ? props.CSBID : props.CSBID != null ? String(props.CSBID) : "";
  if (!/^\d{15}$/.test(csbid)) return null;
  const polys = polygonsOf(feature.geometry);
  if (polys.length === 0) return null;
  const largest = polys.reduce((a, b) => (ringArea(b.outer) > ringArea(a.outer) ? b : a));
  const ring = largest.outer;
  const pts = ring.slice(0, -1);
  const center = {
    lon: pts.reduce((s, p) => s + p[0], 0) / pts.length,
    lat: pts.reduce((s, p) => s + p[1], 0) / pts.length,
  };
  const cropHistory: { year: number; crop: string }[] = [];
  for (const year of CDL_YEARS) {
    const code = props[`CDL${year}`];
    if (typeof code !== "number") continue;
    const crop = cdlCropName(code);
    if (crop) cropHistory.push({ year, crop });
  }
  const acres = typeof props.CSBACRES === "number" && Number.isFinite(props.CSBACRES) ? Math.round(props.CSBACRES * 10) / 10 : null;
  return {
    csbid,
    acres,
    county: typeof props.CNTY === "string" && props.CNTY ? props.CNTY : null,
    stateFips: typeof props.STATEFIPS === "string" ? props.STATEFIPS : props.STATEFIPS != null ? String(props.STATEFIPS) : null,
    ring,
    center,
    cropHistory,
  };
}

async function queryFeatures(params: string): Promise<Feature[]> {
  const json = (await fetchJson(`${SERVICE}?${params}&f=geojson`, { timeoutMs: 7000 })) as {
    features?: unknown;
    error?: { message?: unknown };
  } | null;
  // ArcGIS reports its own errors with HTTP 200 and an "error" object.
  if (json?.error) throw new SourceError("http", "The service refused the query.");
  return Array.isArray(json?.features) ? (json.features as Feature[]) : [];
}

const GEOMETRY_PARAMS = "&returnGeometry=true&outSR=4326&geometryPrecision=6";

// ---- public API ----

/**
 * The field boundary at a point (Minnesota only). A point in a gap between polygons (a road, a farmstead) snaps to
 * the nearest boundary within 30 m, and the hit carries distanceM so the caller can say so.
 * Source: https://services3.arcgis.com/g6eV2CrSSwCZj8Mc/arcgis/rest/services/NASS_Crop_Sequence_Boundaries_2024/FeatureServer/0/query
 */
export function csbAtPoint(lat: number, lon: number): Promise<Fetched<CsbHit>> {
  if (!validPoint(lat, lon) || !inCoverage(lat, lon)) return Promise.resolve(unavailable(SOURCE, OUTSIDE));
  const base =
    `geometry=${lon.toFixed(6)},${lat.toFixed(6)}&geometryType=esriGeometryPoint&inSR=4326` +
    `&spatialRel=esriSpatialRelIntersects&outFields=${OUT_FIELDS}${GEOMETRY_PARAMS}`;

  return settle<CsbHit>(
    SOURCE,
    async () => {
      const exact = (await queryFeatures(base)).map((f) => ({ f, hit: toHit(f) })).filter((x) => x.hit !== null);
      if (exact.length > 0) {
        // Several polygons at one point is unusual; take the largest.
        const best = exact.reduce((a, b) => ((b.hit?.acres ?? 0) > (a.hit?.acres ?? 0) ? b : a));
        return best.hit;
      }
      // Nothing under the point: look for the nearest polygon within one CDL cell.
      const near = await queryFeatures(`${base}&distance=${SNAP_M}&units=esriSRUnit_Meter`);
      let best: { hit: CsbHit; d: number } | null = null;
      for (const f of near) {
        const hit = toHit(f);
        if (!hit) continue;
        const polys = polygonsOf(f.geometry);
        const inside = polys.some((p) => pointInPoly(lon, lat, p));
        const d = inside ? 0 : Math.min(...polys.flatMap((p) => [p.outer, ...p.holes]).map((r) => distanceToRingM(lon, lat, r)));
        if (d <= SNAP_M && (!best || d < best.d)) best = { hit, d };
      }
      if (!best) return null;
      return best.d > 0 ? { ...best.hit, distanceM: Math.round(best.d) } : best.hit;
    },
    "The USDA field boundary service",
  );
}

/** A field boundary by its 15-digit CSBID. The id also says where it is, but the service decides. */
export function csbById(csbid: string): Promise<Fetched<CsbHit>> {
  if (typeof csbid !== "string" || !/^\d{15}$/.test(csbid)) {
    return Promise.resolve(unavailable(SOURCE, "That is not a USDA field boundary id (15 digits)."));
  }
  const params = `where=CSBID='${csbid}'&outFields=${OUT_FIELDS}${GEOMETRY_PARAMS}&resultRecordCount=1`;
  return settle<CsbHit>(
    SOURCE,
    async () => {
      const features = await queryFeatures(params);
      for (const f of features) {
        const hit = toHit(f);
        if (hit) return hit;
      }
      return null;
    },
    "The USDA field boundary service",
  );
}

/**
 * Field boundaries inside a box (west, south, east, north in degrees), up to `limit`. Outlines are simplified
 * to about 2 m so a few hundred fit in one answer.
 */
export function csbInBbox(w: number, s: number, e: number, n: number, limit = 150): Promise<Fetched<CsbHit[]>> {
  if (![w, s, e, n].every(Number.isFinite) || w >= e || s >= n) {
    return Promise.resolve(unavailable(SOURCE, "The USDA field boundary service needs a valid box."));
  }
  const overlaps = e >= CSB_COVERAGE.west && w <= CSB_COVERAGE.east && n >= CSB_COVERAGE.south && s <= CSB_COVERAGE.north;
  if (!overlaps) return Promise.resolve(unavailable(SOURCE, OUTSIDE));
  const count = Math.max(1, Math.min(500, Math.floor(Number.isFinite(limit) ? limit : 150)));
  const params =
    `geometry=${w.toFixed(6)},${s.toFixed(6)},${e.toFixed(6)},${n.toFixed(6)}&geometryType=esriGeometryEnvelope&inSR=4326` +
    `&spatialRel=esriSpatialRelIntersects&outFields=${OUT_FIELDS}${GEOMETRY_PARAMS}` +
    `&resultRecordCount=${count}&maxAllowableOffset=0.00002`;
  return settle<CsbHit[]>(
    SOURCE,
    async () => {
      const features = await queryFeatures(params);
      const hits = features.map(toHit).filter((h): h is CsbHit => h !== null);
      return hits.length > 0 ? hits : null;
    },
    "The USDA field boundary service",
  );
}
