// Small geometry helpers for the welcome search: is a point inside the bundled county map, which
// looked-up field sits at the searched spot, how far away the others are, and how a point is
// written in words. Pure, no I/O.

import { CORE_COUNTIES } from "@/components/shared/geo/counties";
import { SIX_COUNTY_BBOX, type LonLat } from "@/components/shared/geo/projection";
import type { CsbField, GeocodeMatch } from "@/components/shared/routes";
import { makeT, type TFunction } from "@/lib/i18n/translate";

const EN = makeT("en");

/** Length of one degree of latitude; the same figure the shared projection uses. */
const KM_PER_DEG_LAT = 110.95;
const MILES_PER_KM = 0.621371;

export function kmToMiles(km: number): number {
  return km * MILES_PER_KM;
}

/** True inside the six-county box the bundled county map covers (a point anywhere on Earth can still be analysed). */
export function inCoverage(lat: number, lon: number): boolean {
  const b = SIX_COUNTY_BBOX;
  return lon >= b.west && lon <= b.east && lat >= b.south && lat <= b.north;
}

/** "Cabarrus, Iredell, Mecklenburg, Rowan, Stanly and Union", from the bundled outlines. */
export function coveredCounties(t: TFunction = EN): string {
  const names = CORE_COUNTIES.map((c) => c.name).sort((a, b) => a.localeCompare(b));
  if (names.length < 2) return names.join("");
  return t("welcome.geo.listAnd", { list: names.slice(0, -1).join(", "), last: names[names.length - 1] });
}

const isPoint = (p: unknown): p is LonLat =>
  Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);

/**
 * The route wrapper casts whatever the backend sends, so check the shape before it reaches the map:
 * an id and one closed ring of [lon, lat] points are the least a field needs to be drawn.
 */
export function isCsbField(value: unknown): value is CsbField {
  if (!value || typeof value !== "object") return false;
  const f = value as Partial<CsbField>;
  const ring: unknown = f.outline?.coordinates?.[0];
  return (
    typeof f.csbid === "string" &&
    f.csbid.length > 0 &&
    f.outline?.type === "Polygon" &&
    Array.isArray(ring) &&
    ring.length >= 3 &&
    ring.every(isPoint)
  );
}

export function isGeocodeMatch(value: unknown): value is GeocodeMatch {
  if (!value || typeof value !== "object") return false;
  const m = value as Partial<GeocodeMatch>;
  return typeof m.label === "string" && m.label.length > 0 && Number.isFinite(m.lat) && Number.isFinite(m.lon);
}

/** Middle of a field outline (mean of its corners; the closing point is not counted twice). */
export function fieldCentre(field: CsbField): { lat: number; lon: number } {
  const ring = field.outline.coordinates[0];
  const first = ring[0];
  const last = ring[ring.length - 1];
  const closed = ring.length > 1 && first[0] === last[0] && first[1] === last[1];
  const points = closed ? ring.slice(0, -1) : ring;
  let lon = 0;
  let lat = 0;
  for (const p of points) {
    lon += p[0];
    lat += p[1];
  }
  return { lat: lat / points.length, lon: lon / points.length };
}

/** Ray casting: is the point inside the field's outer ring? */
function contains(field: CsbField, lat: number, lon: number): boolean {
  const ring = field.outline.coordinates[0];
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Miles from a point to a field: 0 when the point is inside it, else the distance to its middle. */
export function milesToField(lat: number, lon: number, field: CsbField): number {
  if (contains(field, lat, lon)) return 0;
  const centre = fieldCentre(field);
  const dLat = (centre.lat - lat) * KM_PER_DEG_LAT;
  const dLon = (centre.lon - lon) * KM_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
  return kmToMiles(Math.hypot(dLat, dLon));
}

/** 0 -> "at this spot", 0.04 -> "under 0.1 mi away", 1.26 -> "1.3 mi away". */
export function milesAway(miles: number, t: TFunction = EN): string {
  if (miles === 0) return t("welcome.geo.atSpot");
  if (miles < 0.1) return t("welcome.geo.under");
  return t("welcome.geo.away", { miles: miles.toFixed(1) });
}

/** 13.3 / -87.19 -> "13.30° N, 87.19° W". Two decimals is about 1 km, which is as exact as a search spot needs. */
export function formatCoords(lat: number, lon: number, t: TFunction = EN): string {
  const part = (value: number, positive: string, negative: string) => `${Math.abs(value).toFixed(2)}° ${value >= 0 ? positive : negative}`;
  return `${part(lat, "N", "S")}, ${part(lon, "E", t("welcome.geo.west"))}`;
}

/** "Choluteca, Honduras": the distinct, non-empty parts joined (a county that already says its state is not repeated). */
export function placeLabel(parts: readonly (string | undefined | null)[]): string {
  const seen: string[] = [];
  for (const raw of parts) {
    const part = raw?.trim();
    if (!part) continue;
    if (seen.some((s) => s.toLowerCase().includes(part.toLowerCase()) || part.toLowerCase().includes(s.toLowerCase()))) continue;
    seen.push(part);
  }
  return seen.join(", ");
}

/** "your location" -> "Your location". */
export function capitalise(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}
