// Elevation and slope for one point, from a 3 x 3 grid of Copernicus DEM heights.

import type { Source } from "../../types";
import { fetchJson, settle, unavailable, validPoint, type Fetched } from "./http";

export type SlopeInfo = {
  /** Height of the centre cell above sea level, metres. */
  elevationM: number;
  /** Ground slope around the point, percent (rise over run x 100), Horn's 3 x 3 method over 100 m cells. */
  slopePct: number;
  /** Highest minus lowest of the nine heights, metres. */
  reliefM: number;
};

const SOURCE: Source = {
  dataset: "Copernicus DEM GLO-90 via the Open-Meteo Elevation API",
  provider: "Open-Meteo",
  resolution: "90 m",
  url: "https://open-meteo.com/en/docs/elevation-api",
};

/** Grid step between neighbouring sample points, metres. */
const STEP_M = 100;
const M_PER_DEG_LAT = 111320;

/**
 * Slope from a 3 x 3 grid of heights, 100 m apart.
 * Source: https://api.open-meteo.com/v1/elevation?latitude=a,b,...&longitude=a,b,... (one call, nine points)
 * Docs: https://open-meteo.com/en/docs/elevation-api
 */
export function fetchSlope(lat: number, lon: number): Promise<Fetched<SlopeInfo>> {
  if (!validPoint(lat, lon)) {
    return Promise.resolve(unavailable(SOURCE, "The elevation service needs a valid latitude and longitude."));
  }
  const dLat = STEP_M / M_PER_DEG_LAT;
  // Keep the longitude step finite near the poles.
  const dLon = dLat / Math.max(Math.cos((Math.min(Math.abs(lat), 89) * Math.PI) / 180), 0.0175);

  // Row-major from north-west to south-east: a b c / d e f / g h i.
  const lats: number[] = [];
  const lons: number[] = [];
  for (const dy of [1, 0, -1]) {
    for (const dx of [-1, 0, 1]) {
      lats.push(lat + dy * dLat);
      lons.push(lon + dx * dLon);
    }
  }
  const url =
    "https://api.open-meteo.com/v1/elevation" + // https://api.open-meteo.com/v1/elevation
    `?latitude=${lats.map((v) => v.toFixed(6)).join(",")}` +
    `&longitude=${lons.map((v) => v.toFixed(6)).join(",")}`;

  return settle<SlopeInfo | "water">(
    SOURCE,
    async () => {
      const json = (await fetchJson(url, { timeoutMs: 6000 })) as { elevation?: unknown } | null;
      const raw = json?.elevation;
      if (!Array.isArray(raw) || raw.length !== 9) return null;
      const z = raw.map((v) => (typeof v === "number" && Number.isFinite(v) ? v : NaN));
      if (z.some((v) => Number.isNaN(v))) return null;
      // An all-zero grid is the sea or a large lake (the DEM reports 0 m there), not a field.
      if (z.every((v) => v === 0)) return "water";
      return slopeFromGrid(z);
    },
    "The elevation service",
  ).then((res): Fetched<SlopeInfo> => {
    if (res.ok === false) return res;
    const data = res.data;
    if (typeof data === "string") return unavailable(SOURCE, "This point looks like open water.");
    return { ok: true, data, source: res.source };
  });
}

/** Horn's method on nine heights in row-major order from the north-west corner. Pure, exported for tests. */
export function slopeFromGrid(z: number[]): SlopeInfo | null {
  if (z.length !== 9) return null;
  const [a, b, c, d, e, f, g, h, i] = z;
  const dzdx = (c + 2 * f + i - (a + 2 * d + g)) / (8 * STEP_M);
  const dzdy = (g + 2 * h + i - (a + 2 * b + c)) / (8 * STEP_M);
  const slopePct = Math.round(100 * Math.sqrt(dzdx * dzdx + dzdy * dzdy) * 10) / 10;
  return {
    elevationM: Math.round(e),
    slopePct,
    reliefM: Math.round((Math.max(...z) - Math.min(...z)) * 10) / 10,
  };
}
