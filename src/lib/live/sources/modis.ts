// MODIS vegetation greenness (NDVI) by calendar month for one point. Best effort: the ORNL DAAC web
// service is slow and sometimes unreachable, so every failure degrades to "no satellite greenness".

import type { Source } from "../../types";
import { SourceError, fetchJson, settle, unavailable, validPoint, type Fetched } from "./http";

export type NdviMonthly = {
  /** Mean NDVI (-0.2 to 1) for January to December, 2 decimals. */
  ndvi: number[];
  /** "2023–2025", the years averaged. */
  years: string;
};

const BASE = "https://modis.ornl.gov/rst/api/v1/MOD13Q1";
const BAND = "250m_16_days_NDVI";
const SCALE = 0.0001;
const CHUNK = 10; // the service accepts at most ten dates per subset call
const IN_FLIGHT = 4;
const BUDGET_MS = 8000;

type DateRow = { modisDate: string; year: number; month: number };

function modisSource(years: string): Source {
  return {
    dataset: "MODIS/Terra Vegetation Indices 16-Day 250 m (MOD13Q1) via ORNL DAAC",
    provider: "NASA",
    years,
    resolution: "250 m",
    url: "https://modis.ornl.gov/data/modis_webservice.html",
  };
}

/**
 * Average NDVI for each calendar month over the last three full years.
 * Source: https://modis.ornl.gov/rst/api/v1/MOD13Q1/dates and /subset (ORNL DAAC MODIS web service)
 * Docs: https://modis.ornl.gov/data/modis_webservice.html
 * Scale factor 0.0001; fill values (below -0.2) are dropped. Fails unless every month has at least one reading.
 */
export function fetchNdviMonthly(lat: number, lon: number, lastFullYear: number): Promise<Fetched<NdviMonthly>> {
  const years = Number.isInteger(lastFullYear) ? `${lastFullYear - 2}–${lastFullYear}` : "";
  const source = modisSource(years);
  if (!validPoint(lat, lon) || !Number.isInteger(lastFullYear)) {
    return Promise.resolve(unavailable(source, "MODIS needs a valid point and year."));
  }
  const firstYear = lastFullYear - 2;
  const coords = `latitude=${lat.toFixed(5)}&longitude=${lon.toFixed(5)}`;
  const budget = AbortSignal.timeout(BUDGET_MS);

  return settle<NdviMonthly>(
    source,
    async () => {
      // 1) Which 16-day composites exist for this point.
      const datesJson = (await fetchJson(`${BASE}/dates?${coords}`, { timeoutMs: BUDGET_MS, signal: budget })) as {
        dates?: { modis_date?: unknown; calendar_date?: unknown }[];
      } | null;
      const rows: DateRow[] = [];
      for (const d of datesJson?.dates ?? []) {
        if (typeof d.modis_date !== "string" || typeof d.calendar_date !== "string") continue;
        const year = Number(d.calendar_date.slice(0, 4));
        const month = Number(d.calendar_date.slice(5, 7));
        if (year >= firstYear && year <= lastFullYear && month >= 1 && month <= 12) {
          rows.push({ modisDate: d.modis_date, year, month });
        }
      }
      if (rows.length === 0) return null;
      rows.sort((a, b) => (a.modisDate < b.modisDate ? -1 : 1));
      const byModisDate = new Map(rows.map((r) => [r.modisDate, r]));

      // 2) Values, ten dates at a time, four calls at once.
      const chunks: DateRow[][] = [];
      for (let i = 0; i < rows.length; i += CHUNK) chunks.push(rows.slice(i, i + CHUNK));
      const sums = Array.from({ length: 12 }, () => 0);
      const counts = Array.from({ length: 12 }, () => 0);
      let next = 0;
      let failures = 0;
      const worker = async () => {
        while (next < chunks.length && !budget.aborted) {
          const chunk = chunks[next++];
          const url =
            `${BASE}/subset?${coords}&band=${BAND}` +
            `&startDate=${chunk[0].modisDate}&endDate=${chunk[chunk.length - 1].modisDate}` +
            "&kmAboveBelow=0&kmLeftRight=0";
          try {
            const json = (await fetchJson(url, { timeoutMs: BUDGET_MS, signal: budget })) as {
              subset?: { modis_date?: unknown; data?: unknown }[];
            } | null;
            for (const s of json?.subset ?? []) {
              if (typeof s.modis_date !== "string" || !Array.isArray(s.data)) continue;
              const row = byModisDate.get(s.modis_date);
              const raw = s.data[0];
              if (!row || typeof raw !== "number") continue;
              const v = raw * SCALE;
              if (v < -0.2) continue; // fill value or unusable pixel
              sums[row.month - 1] += v;
              counts[row.month - 1] += 1;
            }
          } catch {
            failures += 1;
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(IN_FLIGHT, chunks.length) }, worker));

      if (counts.some((c) => c === 0)) {
        if (failures > 0 || budget.aborted) {
          throw budget.aborted
            ? new SourceError("timeout", "MODIS did not return every month in time.", { timeoutMs: BUDGET_MS })
            : new SourceError("network", "MODIS did not return every month.");
        }
        return null;
      }
      return { ndvi: sums.map((s, i) => Math.round((s / counts[i]) * 100) / 100), years };
    },
    "NASA MODIS",
  );
}
