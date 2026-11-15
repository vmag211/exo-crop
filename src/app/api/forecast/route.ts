// GET /api/forecast?fieldId=<id>: 16-day daily forecast for a field (F5 inputs).
// The id is a frozen field slug ("union-corn") or a live field id ("p-34980-n80470": any point on Earth, the
// point is read from the id itself, see src/lib/fieldId.ts).
// Live: Open-Meteo (no key), cached for an hour. Offline or on failure: the saved snapshot in
// data/forecast/<fieldId>.json (frozen fields only; a live id has none, so a failed call is a 502).
// Response follows the pipeline TimeSeries convention:
// { fieldId, mode: "live" | "snapshot", fetchedAt, source, dates, vars: { <open-meteo daily name>: (number|null)[] }, units }

import { readFile } from "node:fs/promises";
import path from "node:path";

import { cacheLife } from "next/cache";
import type { NextRequest } from "next/server";

import { DATA_DIR, getField, getFieldIndex } from "@/lib/data";
import { parseLiveFieldId } from "@/lib/fieldId";
import type { Source } from "@/lib/types";

// Open-Meteo Forecast API docs: https://open-meteo.com/en/docs
const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";
const DAILY_VARS = [
  "precipitation_sum",
  "precipitation_probability_max",
  "temperature_2m_max",
  "temperature_2m_min",
  "et0_fao_evapotranspiration",
  "vapour_pressure_deficit_max",
] as const;
const FORECAST_DAYS = 16;
const TIMEOUT_MS = 8_000;
const FIELD_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

const SOURCE: Source = {
  dataset: "Open-Meteo 16-day forecast",
  provider: "Open-Meteo",
  resolution: "daily, ~11 km (best-match models)",
  url: "https://open-meteo.com/en/docs",
};

type Forecast = {
  fieldId: string;
  mode: "live" | "snapshot";
  fetchedAt: string | null;
  source: Source;
  lat: number | null;
  lon: number | null;
  timezone: string | null;
  dates: string[];
  vars: Record<string, (number | null)[]>;
  units: Record<string, string>;
};

type OpenMeteoDaily = {
  timezone?: string;
  latitude?: number;
  longitude?: number;
  daily_units?: Record<string, string>;
  daily?: Record<string, unknown[]> & { time?: string[] };
};

export async function GET(request: NextRequest) {
  const fieldId = request.nextUrl.searchParams.get("fieldId") ?? "";
  if (!FIELD_ID.test(fieldId)) {
    return error(400, "bad_field_id", "Pass ?fieldId=<id>, for example ?fieldId=union-corn.");
  }

  const coords = await fieldCoords(fieldId);
  const snapshotPromise = readSnapshot(fieldId);

  if (coords) {
    try {
      const live = await fetchOpenMeteo(round(coords.lat), round(coords.lon));
      return Response.json(
        { ...live, fieldId },
        { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } },
      );
    } catch (err) {
      console.warn(`[api/forecast] live forecast failed for ${fieldId}: ${err instanceof Error ? err.message : "error"}`);
    }
  }

  const snapshot = await snapshotPromise;
  if (snapshot) {
    // Short CDN life so a later request retries the live forecast.
    return Response.json(snapshot, { headers: { "Cache-Control": "public, s-maxage=300" } });
  }
  if (!coords) return error(404, "field_not_found", `No field with id "${fieldId}".`);
  return error(502, "forecast_unavailable", "The forecast is unavailable and no saved snapshot exists for this field.");
}

// ---------------------------------------------------------------------------

/** Live Open-Meteo call, cached per rounded location for an hour (Cache Components `use cache`). */
async function fetchOpenMeteo(lat: number, lon: number): Promise<Omit<Forecast, "fieldId">> {
  "use cache";
  cacheLife("hours");

  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    daily: DAILY_VARS.join(","),
    forecast_days: String(FORECAST_DAYS),
    timezone: "auto",
  });
  // Open-Meteo Forecast API (no key): https://open-meteo.com/en/docs
  const res = await fetch(`${OPEN_METEO_URL}?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const json = (await res.json()) as OpenMeteoDaily;
  const parsed = fromOpenMeteo(json);
  if (!parsed || parsed.dates.length === 0) throw new Error("Open-Meteo returned no daily data");
  return { ...parsed, mode: "live", fetchedAt: new Date().toISOString() };
}

function fromOpenMeteo(json: OpenMeteoDaily): Pick<Forecast, "dates" | "vars" | "units" | "timezone" | "lat" | "lon" | "source"> | null {
  const daily = json.daily;
  if (!daily || !Array.isArray(daily.time)) return null;
  const vars: Forecast["vars"] = {};
  const units: Forecast["units"] = {};
  for (const [key, values] of Object.entries(daily)) {
    if (key === "time" || !Array.isArray(values)) continue;
    vars[key] = values.map(toNum);
    if (json.daily_units?.[key]) units[key] = json.daily_units[key];
  }
  return {
    dates: daily.time.map(String),
    vars,
    units,
    timezone: json.timezone ?? null,
    lat: json.latitude ?? null,
    lon: json.longitude ?? null,
    source: SOURCE,
  };
}

/**
 * data/forecast/<fieldId>.json. Accepts the raw Open-Meteo response, the pipeline TimeSeries
 * convention ({ source, field_id, dates, vars, units }), or this route's own response shape.
 */
async function readSnapshot(fieldId: string): Promise<Forecast | null> {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(path.join(DATA_DIR, "forecast", `${fieldId}.json`), "utf8"));
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  if (obj.daily && typeof obj.daily === "object") {
    const parsed = fromOpenMeteo(obj as OpenMeteoDaily);
    if (!parsed) return null;
    return { ...parsed, fieldId, mode: "snapshot", fetchedAt: str(obj.fetchedAt) ?? str(obj.fetched_at) };
  }

  if (Array.isArray(obj.dates) && obj.vars && typeof obj.vars === "object") {
    const vars: Forecast["vars"] = {};
    for (const [k, v] of Object.entries(obj.vars as Record<string, unknown>)) {
      if (Array.isArray(v)) vars[k] = v.map(toNum);
    }
    const src = obj.source as Partial<Source> | undefined;
    return {
      fieldId,
      mode: "snapshot",
      fetchedAt: str(obj.fetchedAt) ?? str(obj.fetched_at),
      source: src && typeof src.dataset === "string" && typeof src.url === "string" ? (src as Source) : SOURCE,
      lat: typeof obj.lat === "number" ? obj.lat : null,
      lon: typeof obj.lon === "number" ? obj.lon : null,
      timezone: str(obj.timezone),
      dates: (obj.dates as unknown[]).map(String),
      vars,
      units: (obj.units as Record<string, string> | undefined) ?? {},
    };
  }
  return null;
}

async function fieldCoords(fieldId: string): Promise<{ lat: number; lon: number } | null> {
  // A live field id ("p-34980-n80470") carries its own point: no file to read.
  const live = parseLiveFieldId(fieldId);
  if (live) return live;
  try {
    const field = await getField(fieldId);
    if (field && Number.isFinite(field.lat) && Number.isFinite(field.lon)) return { lat: field.lat, lon: field.lon };
  } catch {
    /* fall through to the index */
  }
  try {
    const hit = (await getFieldIndex())?.find((f) => f.id === fieldId);
    if (hit && Number.isFinite(hit.lat) && Number.isFinite(hit.lon)) return { lat: hit.lat, lon: hit.lon };
  } catch {
    /* no coords */
  }
  return null;
}

function round(x: number): number {
  return Math.round(x * 100) / 100;
}

function toNum(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function str(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}

function error(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status });
}
