// The 16-day weather forecast for one point, from Open-Meteo (no API key).
// This is the only file in src/lib/live/planting that does I/O. It never throws: a failure comes
// back as { ok: false, reason } so the caller can carry on without a forecast.

import type { Source } from "../../types";

export type ForecastDaily = {
  /** ISO dates, one per forecast day, in the local time zone of the point. */
  dates: string[];
  /** Daily rain (and melted snow), mm. */
  precipMm: (number | null)[];
  /** FAO-56 reference evapotranspiration, mm per day. */
  et0Mm: (number | null)[];
  tmaxC: (number | null)[];
  tminC: (number | null)[];
};

export type ForecastResult =
  | { ok: true; data: ForecastDaily; source: Source }
  | { ok: false; reason: string; source: Source };

export const FORECAST_SOURCE: Source = {
  dataset: "Open-Meteo 16-day forecast",
  provider: "Open-Meteo",
  resolution: "daily, ~11 km (best-match models)",
  url: "https://open-meteo.com/en/docs",
};

// Source: Open-Meteo Forecast API, docs https://open-meteo.com/en/docs
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const DAILY = "precipitation_sum,et0_fao_evapotranspiration,temperature_2m_max,temperature_2m_min";
const TIMEOUT_MS = 6000;
const USER_AGENT = "ExoCrop/1.0 (NASA Space Apps 2026 demo)";

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** A column of numbers padded or cut to `length`; anything that is not a finite number becomes null. */
function column(value: unknown, length: number): (number | null)[] {
  const out: (number | null)[] = [];
  const list = Array.isArray(value) ? (value as unknown[]) : [];
  for (let i = 0; i < length; i++) {
    const v = list[i];
    out.push(typeof v === "number" && Number.isFinite(v) ? v : null);
  }
  return out;
}

function fail(reason: string): ForecastResult {
  return { ok: false, reason, source: FORECAST_SOURCE };
}

export async function fetchForecast(lat: number, lon: number): Promise<ForecastResult> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return fail("That is not a valid latitude and longitude, so no forecast was requested.");
  }
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    daily: DAILY,
    forecast_days: "16",
    timezone: "auto",
  });
  try {
    const res = await fetch(`${FORECAST_URL}?${params.toString()}`, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return fail(`Open-Meteo answered with HTTP ${res.status}.`);
    const body: unknown = await res.json();
    if (!isRecord(body) || !isRecord(body.daily) || !Array.isArray(body.daily.time)) {
      return fail("Open-Meteo sent a forecast in a shape we do not recognise.");
    }
    const daily = body.daily;
    const dates = (daily.time as unknown[]).filter((t): t is string => typeof t === "string");
    if (dates.length === 0) return fail("Open-Meteo returned no forecast days for this place.");
    const data: ForecastDaily = {
      dates,
      precipMm: column(daily.precipitation_sum, dates.length),
      et0Mm: column(daily.et0_fao_evapotranspiration, dates.length),
      tmaxC: column(daily.temperature_2m_max, dates.length),
      tminC: column(daily.temperature_2m_min, dates.length),
    };
    if (!data.precipMm.some((v) => v !== null)) return fail("Open-Meteo has no rain forecast for this place.");
    return { ok: true, data, source: FORECAST_SOURCE };
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "TimeoutError" || name === "AbortError") {
      return fail(`Open-Meteo did not answer within ${TIMEOUT_MS / 1000} seconds.`);
    }
    const cause = error instanceof Error ? (error as { cause?: { code?: unknown } }).cause : undefined;
    const code = typeof cause?.code === "string" ? ` (${cause.code})` : "";
    return fail(`Open-Meteo could not be reached${code}.`);
  }
}
