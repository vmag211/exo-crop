// Search: turn what a grower types (coordinates, a US street address, a place name) into points on the map.
// Order in geocodeAny: coordinates, then the US Census for things that look like a US address, then Open-Meteo
// place names. Neither geocoder needs a key.

import { describeFailure, fetchJson } from "./http";

export type GeocodeMatch = { label: string; lat: number; lon: number; countryCode?: string };

export type GeocodeResult = {
  matches: GeocodeMatch[];
  /** The searches that were run, in order, in plain words, e.g. "US Census address search". */
  tried: string[];
  /** Searches that did not answer (so "no matches" may not mean "no such place"). */
  failed: string[];
};

const MAX_QUERY = 200;
const MAX_MATCHES = 6;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

// ---- coordinates ----

const PLAIN = /^\s*([+-]?\d+(?:\.\d+)?)\s*(?:,|\s)\s*([+-]?\d+(?:\.\d+)?)\s*$/;
const HEMI =
  /^\s*([NSns])?\s*(\d+(?:\.\d+)?)\s*°?\s*([NSns])?\s*[,\s]\s*([EWew])?\s*(\d+(?:\.\d+)?)\s*°?\s*([EWew])?\s*$/;

/**
 * "35.2, -80.8", "35.2 -80.8" and "13.3N 87.19W" (also "N13.3 W87.19") to a point; null for anything else.
 * Latitude must be within 90 and longitude within 180.
 */
export function parseLatLon(q: string): { lat: number; lon: number } | null {
  if (typeof q !== "string" || q.length > 80) return null;
  let lat: number;
  let lon: number;
  const plain = PLAIN.exec(q);
  if (plain) {
    lat = Number(plain[1]);
    lon = Number(plain[2]);
  } else {
    const h = HEMI.exec(q);
    if (!h) return null;
    const ns = (h[1] ?? h[3])?.toUpperCase();
    const ew = (h[4] ?? h[6])?.toUpperCase();
    // Each number takes one hemisphere letter, before or after it, not both and not neither.
    if (!ns || !ew || (h[1] && h[3]) || (h[4] && h[6])) return null;
    lat = Number(h[2]) * (ns === "S" ? -1 : 1);
    lon = Number(h[5]) * (ew === "W" ? -1 : 1);
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}

// ---- US addresses (Census) ----

const US_STATES = [
  "alabama", "alaska", "arizona", "arkansas", "california", "colorado", "connecticut", "delaware",
  "florida", "georgia", "hawaii", "idaho", "illinois", "indiana", "iowa", "kansas", "kentucky",
  "louisiana", "maine", "maryland", "massachusetts", "michigan", "minnesota", "mississippi", "missouri",
  "montana", "nebraska", "nevada", "new hampshire", "new jersey", "new mexico", "new york",
  "north carolina", "north dakota", "ohio", "oklahoma", "oregon", "pennsylvania", "rhode island",
  "south carolina", "south dakota", "tennessee", "texas", "utah", "vermont", "virginia", "washington",
  "west virginia", "wisconsin", "wyoming", "district of columbia", "puerto rico",
];
const STATE_NAME = new RegExp(`(?:^|[\\s,])(?:${US_STATES.join("|")})(?:$|[\\s,])`, "i");
// Two-letter codes count only in capitals ("IA"), so "in", "or" and "me" in a place name do not.
const STATE_ABBR =
  /(?:^|[\s,])(?:AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC|PR)(?:$|[\s,.]|\d)/;
const USA_WORD = /\b(?:USA|U\.S\.A\.?|United States(?: of America)?)\b/i;
const HOUSE_NUMBER = /^\s*\d+[A-Za-z]?\s+[A-Za-z]/;

function looksLikeUSAddress(q: string): boolean {
  return HOUSE_NUMBER.test(q) || STATE_NAME.test(q) || STATE_ABBR.test(q) || USA_WORD.test(q);
}

async function censusMatches(q: string): Promise<GeocodeMatch[]> {
  // https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=..&benchmark=Public_AR_Current&format=json
  const url =
    "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress" +
    `?address=${encodeURIComponent(q)}&benchmark=Public_AR_Current&format=json`;
  const json = (await fetchJson(url, { timeoutMs: 6000 })) as {
    result?: { addressMatches?: { matchedAddress?: unknown; coordinates?: { x?: unknown; y?: unknown } }[] };
  } | null;
  const out: GeocodeMatch[] = [];
  for (const m of json?.result?.addressMatches ?? []) {
    const lat = num(m.coordinates?.y);
    const lon = num(m.coordinates?.x);
    if (lat === null || lon === null || typeof m.matchedAddress !== "string") continue;
    out.push({ label: m.matchedAddress, lat, lon, countryCode: "US" });
  }
  return out;
}

/** A US street address to points, using the US Census geocoder. Empty when nothing matches or the service is down. */
export async function geocodeUS(q: string): Promise<GeocodeMatch[]> {
  const query = typeof q === "string" ? q.trim() : "";
  if (query.length < 3 || query.length > MAX_QUERY) return [];
  try {
    return await censusMatches(query);
  } catch (err) {
    console.warn(`[live] ${describeFailure(err, "The US Census address search")}`);
    return [];
  }
}

// ---- place names (Open-Meteo) ----

async function openMeteoMatches(name: string): Promise<GeocodeMatch[]> {
  // https://geocoding-api.open-meteo.com/v1/search?name=..&count=6&language=en&format=json
  // Docs: https://open-meteo.com/en/docs/geocoding-api
  const url =
    "https://geocoding-api.open-meteo.com/v1/search" +
    `?name=${encodeURIComponent(name)}&count=${MAX_MATCHES}&language=en&format=json`;
  const json = (await fetchJson(url, { timeoutMs: 6000 })) as {
    results?: {
      name?: unknown;
      admin1?: unknown;
      country?: unknown;
      country_code?: unknown;
      latitude?: unknown;
      longitude?: unknown;
    }[];
  } | null;
  const out: GeocodeMatch[] = [];
  for (const r of json?.results ?? []) {
    const lat = num(r.latitude);
    const lon = num(r.longitude);
    if (lat === null || lon === null || typeof r.name !== "string") continue;
    const parts: string[] = [];
    for (const p of [r.name, r.admin1, r.country]) {
      if (typeof p === "string" && p.trim() && parts[parts.length - 1] !== p.trim()) parts.push(p.trim());
    }
    out.push({
      label: parts.join(", "),
      lat,
      lon,
      countryCode: typeof r.country_code === "string" ? r.country_code.toUpperCase() : undefined,
    });
  }
  return out;
}

/**
 * Place names to points, using Open-Meteo geocoding. Open-Meteo matches place names only, so when the whole
 * query finds nothing the text before the first comma is tried ("Ames, Iowa" then "Ames").
 */
export async function geocodePlace(q: string): Promise<GeocodeMatch[]> {
  const { matches } = await placeSearch(typeof q === "string" ? q.trim() : "");
  return matches;
}

async function placeSearch(
  query: string,
): Promise<{ matches: GeocodeMatch[]; tried: string[]; failed: string[] }> {
  const tried: string[] = [];
  const failed: string[] = [];
  if (query.length < 2 || query.length > MAX_QUERY) return { matches: [], tried, failed };

  const attempt = async (name: string, label: string): Promise<GeocodeMatch[]> => {
    tried.push(label);
    try {
      return await openMeteoMatches(name);
    } catch (err) {
      console.warn(`[live] ${describeFailure(err, "The Open-Meteo place search")}`);
      failed.push("Open-Meteo place search");
      return [];
    }
  };

  let matches = await attempt(query, "Open-Meteo place search");
  const head = query.split(",")[0].trim();
  if (matches.length === 0 && failed.length === 0 && head.length >= 2 && head !== query) {
    matches = await attempt(head, `Open-Meteo place search (“${head}”)`);
  }
  return { matches, tried, failed };
}

// ---- everything ----

/** Distance between two points in metres (haversine). */
function metresBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function dedupe(matches: GeocodeMatch[]): GeocodeMatch[] {
  const kept: GeocodeMatch[] = [];
  for (const m of matches) {
    if (kept.every((k) => metresBetween(k, m) >= 200)) kept.push(m);
  }
  return kept.slice(0, MAX_MATCHES);
}

/**
 * Search anything: coordinates first, then the US Census when the text looks like a US street address,
 * then Open-Meteo place names. Matches closer than 200 m are merged, and at most six come back.
 */
export async function geocodeAny(q: string): Promise<GeocodeResult> {
  const query = typeof q === "string" ? q.trim() : "";
  const result: GeocodeResult = { matches: [], tried: [], failed: [] };
  if (query.length === 0 || query.length > MAX_QUERY) return result;

  const point = parseLatLon(query);
  if (point) {
    result.tried.push("coordinates");
    result.matches = [
      { label: `${point.lat.toFixed(4)}, ${point.lon.toFixed(4)}`, lat: point.lat, lon: point.lon },
    ];
    return result;
  }

  if (looksLikeUSAddress(query)) {
    result.tried.push("US Census address search");
    try {
      result.matches = dedupe(await censusMatches(query));
    } catch (err) {
      console.warn(`[live] ${describeFailure(err, "The US Census address search")}`);
      result.failed.push("US Census address search");
    }
    if (result.matches.length > 0) return result;
  }

  const places = await placeSearch(query);
  result.tried.push(...places.tried);
  result.failed.push(...places.failed);
  result.matches = dedupe(places.matches);
  return result;
}
