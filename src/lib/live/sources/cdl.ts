// USDA NASS Cropland Data Layer (CDL): which crop grew at a point in each year. Best effort.
// The public CropScape service is slow and sometimes unreachable, so every failure degrades to
// "no crop history" and never throws.

import type { Source } from "../../types";
import { fetchText, describeFailure, unavailable, validPoint, type Fetched } from "./http";
import { cdlCropName } from "./cdlCodes";

export type CdlYear = { year: number; code: number; crop: string | null };

// GRS80 ellipsoid and the NAD83 / Conus Albers (EPSG:5070) projection parameters.
const A = 6378137;
const F = 1 / 298.257222101;
const E2 = 2 * F - F * F;
const E = Math.sqrt(E2);
const LAT0 = 23;
const LON0 = -96;
const LAT1 = 29.5;
const LAT2 = 45.5;

const rad = (deg: number) => (deg * Math.PI) / 180;

function qOf(phi: number): number {
  const s = Math.sin(phi);
  return (1 - E2) * (s / (1 - E2 * s * s) - (1 / (2 * E)) * Math.log((1 - E * s) / (1 + E * s)));
}
function mOf(phi: number): number {
  const s = Math.sin(phi);
  return Math.cos(phi) / Math.sqrt(1 - E2 * s * s);
}

const Q0 = qOf(rad(LAT0));
const Q1 = qOf(rad(LAT1));
const Q2 = qOf(rad(LAT2));
const M1 = mOf(rad(LAT1));
const M2 = mOf(rad(LAT2));
const N = (M1 * M1 - M2 * M2) / (Q2 - Q1);
const C = M1 * M1 + N * Q1;
const RHO0 = (A * Math.sqrt(C - N * Q0)) / N;

/**
 * NAD83 / Conus Albers (EPSG:5070) metres for a WGS84 point: Albers equal-area conic on the GRS80
 * ellipsoid (Snyder 1987, "Map Projections: A Working Manual", eqs. 14-13 to 14-15), origin 23 N 96 W,
 * standard parallels 29.5 N and 45.5 N, no false easting or northing.
 */
export function albers5070(lat: number, lon: number): { x: number; y: number } {
  const rho = (A * Math.sqrt(C - N * qOf(rad(lat)))) / N;
  const theta = N * rad(lon - LON0);
  return { x: rho * Math.sin(theta), y: RHO0 - rho * Math.cos(theta) };
}

function cdlSource(firstYear: number, lastYear: number): Source {
  return {
    dataset: "USDA NASS Cropland Data Layer (CropScape)",
    provider: "USDA",
    years: `${firstYear}–${lastYear}`,
    resolution: "30 m",
    url: "https://nassgeodata.gmu.edu/CropScape/",
  };
}

/** Read the class code out of the service's loosely formatted reply ("... value: 5, ..." or <value>5</value>). */
function parseCdlValue(text: string): number | null {
  const m = /value\s*[:=]\s*["']?(\d{1,3})\b/i.exec(text) ?? /<value>\s*(\d{1,3})\s*<\/value>/i.exec(text);
  if (!m) return null;
  const code = Number(m[1]);
  return code > 0 ? code : null;
}

/** One year at one point. null when the service answered without a class (outside the US, or no data). */
async function cdlYear(x: number, y: number, year: number, signal?: AbortSignal): Promise<number | null> {
  // https://nassgeodata.gmu.edu/axis2/services/CDLService/GetCDLValue?year=YYYY&x=X&y=Y (x and y in EPSG:5070 metres)
  // Docs: https://nassgeodata.gmu.edu/CropScape/devhelp/help.html
  const url =
    "https://nassgeodata.gmu.edu/axis2/services/CDLService/GetCDLValue" +
    `?year=${year}&x=${x.toFixed(1)}&y=${y.toFixed(1)}`;
  const text = await fetchText(url, { timeoutMs: 5000, signal });
  return parseCdlValue(text);
}

/**
 * The crop on one point for each year from firstYear to lastYear, newest probed first.
 * Source: USDA NASS CropScape point query, https://nassgeodata.gmu.edu/axis2/services/CDLService/GetCDLValue
 * The last year is tried alone first; if the service does not answer, the rest are not attempted.
 */
export async function fetchCdlHistory(
  lat: number,
  lon: number,
  firstYear: number,
  lastYear: number,
): Promise<Fetched<CdlYear[]>> {
  const source = cdlSource(firstYear, lastYear);
  if (!validPoint(lat, lon) || !Number.isInteger(firstYear) || !Number.isInteger(lastYear) || firstYear > lastYear) {
    return unavailable(source, "The USDA CropScape service needs a valid point and a range of years.");
  }
  // CropScape covers the conterminous United States only.
  if (lat < 24 || lat > 50 || lon < -125.5 || lon > -66) {
    return unavailable(source, "USDA crop maps cover the contiguous United States only.");
  }
  const { x, y } = albers5070(lat, lon);

  let probe: number | null;
  try {
    probe = await cdlYear(x, y, lastYear);
  } catch (err) {
    console.warn(`[live] ${describeFailure(err, "The USDA CropScape service")}`);
    return unavailable(source, "The USDA CropScape service did not answer.");
  }

  const rows: CdlYear[] = [];
  if (probe !== null) rows.push({ year: lastYear, code: probe, crop: cdlCropName(probe) });

  const years: number[] = [];
  for (let yr = firstYear; yr < lastYear; yr++) years.push(yr);

  // At most six requests in flight; a year that fails is dropped, not retried.
  // The whole history stops after 20 s so a slow service cannot hold up the page.
  const budget = AbortSignal.timeout(20000);
  let next = 0;
  const worker = async () => {
    while (next < years.length && !budget.aborted) {
      const year = years[next++];
      try {
        const code = await cdlYear(x, y, year, budget);
        if (code !== null) rows.push({ year, code, crop: cdlCropName(code) });
      } catch {
        /* drop this year */
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, years.length) }, worker));

  rows.sort((a, b) => a.year - b.year);
  if (rows.length === 0) {
    return unavailable(source, "The USDA CropScape service has no crop record for this place.");
  }
  return { ok: true, data: rows, source };
}
