// Where is this point: country, state or department, county, locality. Inside the contiguous United States the
// US Census geographies service answers; everywhere else (and for gaps) OpenStreetMap's Nominatim does.
// Nominatim's usage policy (https://operations.osmfoundation.org/policies/nominatim/) allows at most one request
// a second, so callers cache the finished analysis and never call this in a loop.

import { describeFailure, fetchJson, validPoint } from "./http";

export type Place = {
  /** ISO 3166-1 alpha-2, upper case, e.g. "US", "HN". */
  countryCode: string;
  country: string;
  /** State, department or province, e.g. "Iowa", "Choluteca". */
  admin: string | null;
  /** Two-letter US state code ("IA"); null outside the United States. */
  adminAbbr: string | null;
  /** County or municipality, e.g. "Story County". */
  county: string | null;
  /** City, town or village when the service names one. */
  locality: string | null;
  isUS: boolean;
  /** Short label for the field: "Story County, IA" or "Choluteca, Honduras". */
  display: string;
};

export type PlaceResult = { ok: true; place: Place } | { ok: false; reason: string; notLand: boolean };

// Rough box around the contiguous United States; Census answers only inside the country.
const CONUS = { south: 24.4, north: 49.5, west: -125, east: -66.8 };

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);

function displayFor(p: Omit<Place, "display">): string {
  if (p.isUS) {
    const first = p.county ?? p.locality ?? p.admin ?? p.country;
    const tail = p.adminAbbr ?? p.admin;
    return tail && tail !== first ? `${first}, ${tail}` : first;
  }
  const first = p.locality ?? p.county ?? p.admin;
  return first && first !== p.country ? `${first}, ${p.country}` : p.country;
}

type CensusRow = { NAME?: unknown; STUSAB?: unknown };

/**
 * US county and state for a point.
 * Source: https://geocoding.geo.census.gov/geocoder/geographies/coordinates?x=LON&y=LAT&benchmark=Public_AR_Current&vintage=Current_Current&layers=Counties,States&format=json
 */
async function census(lat: number, lon: number): Promise<Place | null> {
  const url =
    "https://geocoding.geo.census.gov/geocoder/geographies/coordinates" +
    `?x=${lon.toFixed(6)}&y=${lat.toFixed(6)}&benchmark=Public_AR_Current&vintage=Current_Current` +
    "&layers=Counties,States&format=json";
  const json = (await fetchJson(url, { timeoutMs: 5000 })) as {
    result?: { geographies?: { Counties?: CensusRow[]; States?: CensusRow[] } };
  } | null;
  const geo = json?.result?.geographies;
  const county = str(geo?.Counties?.[0]?.NAME);
  const state = geo?.States?.[0];
  const admin = str(state?.NAME);
  if (!county || !admin) return null;
  const base = {
    countryCode: "US",
    country: "United States",
    admin,
    adminAbbr: str(state?.STUSAB),
    county,
    locality: null,
    isUS: true,
  };
  return { ...base, display: displayFor(base) };
}

type NominatimAddress = Record<string, unknown>;

/**
 * Any place on Earth, by name.
 * Source: https://nominatim.openstreetmap.org/reverse?lat=..&lon=..&zoom=10&format=jsonv2&accept-language=en
 * Returns null when Nominatim says there is nothing there (open sea).
 */
async function nominatim(lat: number, lon: number): Promise<Place | null> {
  const url =
    "https://nominatim.openstreetmap.org/reverse" +
    `?lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}&zoom=10&format=jsonv2&accept-language=en`;
  const json = (await fetchJson(url, { timeoutMs: 5000 })) as {
    error?: unknown;
    address?: NominatimAddress;
  } | null;
  if (!json || json.error || !json.address) return null;
  const a = json.address;
  const country = str(a.country);
  const code = str(a.country_code)?.toUpperCase() ?? null;
  if (!country || !code) return null;

  const isUS = code === "US";
  // "US-IA" -> "IA"
  const lvl4 = str(a["ISO3166-2-lvl4"]);
  const adminAbbr = isUS && lvl4 && lvl4.startsWith("US-") ? lvl4.slice(3) : null;
  const base = {
    countryCode: code,
    country,
    admin: str(a.state) ?? str(a.region),
    adminAbbr,
    county: str(a.county) ?? str(a.municipality),
    locality: str(a.city) ?? str(a.town) ?? str(a.village) ?? str(a.hamlet),
    isUS,
  };
  return { ...base, display: displayFor(base) };
}

/**
 * Reverse-geocode a point. notLand is true only when the services answered and found no country there
 * (open water, polar ice); a service that did not answer gives notLand false with the reason.
 */
export async function reversePlace(lat: number, lon: number): Promise<PlaceResult> {
  if (!validPoint(lat, lon)) {
    return { ok: false, reason: "That is not a valid latitude and longitude.", notLand: false };
  }

  const insideUS = lat >= CONUS.south && lat <= CONUS.north && lon >= CONUS.west && lon <= CONUS.east;
  if (insideUS) {
    try {
      const place = await census(lat, lon);
      if (place) return { ok: true, place };
    } catch (err) {
      console.warn(`[live] ${describeFailure(err, "The US Census place lookup")}`);
    }
  }

  try {
    const place = await nominatim(lat, lon);
    if (place) return { ok: true, place };
    return { ok: false, reason: "No country or place was found at this point.", notLand: true };
  } catch (err) {
    const reason = describeFailure(err, "The place lookup (OpenStreetMap Nominatim)");
    console.warn(`[live] ${reason}`);
    return { ok: false, reason, notLand: false };
  }
}
