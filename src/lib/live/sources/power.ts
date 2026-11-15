// NASA POWER daily agroclimatology for one point: rain, temperature and root-zone wetness since 2000.

import type { Source } from "../../types";
import { fetchJson, settle, unavailable, validPoint, type Fetched } from "./http";

export type DailyClimate = {
  /** "YYYY-MM-DD", ascending. */
  dates: string[];
  /** Daily rain, mm per day (PRECTOTCORR). null where NASA POWER has a fill value. */
  precipMm: (number | null)[];
  /** Daily highest air temperature at 2 m, degrees C (T2M_MAX). */
  tmaxC: (number | null)[];
  /** Daily lowest air temperature at 2 m, degrees C (T2M_MIN). */
  tminC: (number | null)[];
  /** Root-zone soil wetness, 0 (dry) to 1 (saturated) (GWETROOT). */
  rootWetness: (number | null)[];
};

const PARAMS = ["PRECTOTCORR", "T2M_MAX", "T2M_MIN", "GWETROOT"] as const;
const YMD = /^\d{8}$/;

function powerSource(startYmd: string, endYmd: string): Source {
  return {
    dataset:
      "NASA POWER Daily Agroclimatology (PRECTOTCORR rain, T2M_MAX/T2M_MIN temperature, GWETROOT root-zone wetness)",
    provider: "NASA",
    years: `${startYmd.slice(0, 4)}–${endYmd.slice(0, 4)}`,
    resolution: "0.5° × 0.625° (about 50 km)",
    url: "https://power.larc.nasa.gov/",
  };
}

type PowerSeries = Record<string, number | null | undefined>;

function clean(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v > -900 ? v : null;
}

function series(parameter: Record<string, unknown>, name: string): PowerSeries | null {
  const s = parameter[name];
  return s && typeof s === "object" ? (s as PowerSeries) : null;
}

/**
 * Daily climate for a point, startYmd to endYmd ('YYYYMMDD', inclusive). Default start is 2000-01-01.
 * Source: https://power.larc.nasa.gov/api/temporal/daily/point
 * Docs: https://power.larc.nasa.gov/docs/services/api/temporal/daily/
 * A full 2000 to today pull is about 9,800 days and answers in under a second.
 */
export function fetchPowerDaily(
  lat: number,
  lon: number,
  endYmd: string,
  startYmd = "20000101",
): Promise<Fetched<DailyClimate>> {
  const source = powerSource(startYmd, endYmd);
  if (!validPoint(lat, lon) || !YMD.test(endYmd) || !YMD.test(startYmd)) {
    return Promise.resolve(unavailable(source, "NASA POWER needs a valid latitude, longitude and date range."));
  }
  const url =
    "https://power.larc.nasa.gov/api/temporal/daily/point" + // https://power.larc.nasa.gov/api/temporal/daily/point
    `?parameters=${PARAMS.join(",")}&community=AG` +
    `&longitude=${lon.toFixed(4)}&latitude=${lat.toFixed(4)}` +
    `&start=${startYmd}&end=${endYmd}&format=JSON`;

  return settle<DailyClimate>(
    source,
    async () => {
      const json = (await fetchJson(url, { timeoutMs: 15000 })) as {
        properties?: { parameter?: Record<string, unknown> };
      } | null;
      const parameter = json?.properties?.parameter;
      if (!parameter) return null;
      const rain = series(parameter, "PRECTOTCORR");
      const tmax = series(parameter, "T2M_MAX");
      const tmin = series(parameter, "T2M_MIN");
      const wet = series(parameter, "GWETROOT");
      if (!rain || !tmax || !tmin || !wet) return null;

      const keys = Object.keys(rain).filter((k) => YMD.test(k)).sort();
      if (keys.length === 0) return null;
      const out: DailyClimate = { dates: [], precipMm: [], tmaxC: [], tminC: [], rootWetness: [] };
      for (const k of keys) {
        out.dates.push(`${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`);
        out.precipMm.push(clean(rain[k]));
        out.tmaxC.push(clean(tmax[k]));
        out.tminC.push(clean(tmin[k]));
        out.rootWetness.push(clean(wet[k]));
      }
      // A place with every value missing (open ocean, outside coverage) is "no data", not a series of nulls.
      const anyData = out.precipMm.some((v) => v !== null) || out.tmaxC.some((v) => v !== null);
      return anyData ? out : null;
    },
    "NASA POWER",
  );
}
