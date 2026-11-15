// USDA NRCS SSURGO soil survey for one point, through Soil Data Access (United States only).

import type { Source } from "../../types";
import { fetchJson, settle, unavailable, validPoint, type Fetched } from "./http";

export type SoilInfo = {
  /** Map unit name, e.g. "Nicollet loam, 1 to 3 percent slopes". */
  mapUnit: string;
  /** Largest soil component in the map unit, e.g. "Nicollet". */
  component: string | null;
  /** USDA farmland classification, e.g. "All areas are prime farmland". */
  farmlandClass: string | null;
  /** Erodibility K factor of the top horizon (kwfact), 0 to about 0.7: higher washes away more easily. */
  kFactor: number | null;
  /** Plant-available water in the top 100 cm, millimetres (aws0100wta, cm x 10). */
  awsMm: number | null;
  /** Hydrologic soil group, e.g. "B/D" (A drains fastest, D slowest). */
  hydGroup: string | null;
  /** Drainage class, e.g. "Somewhat poorly drained". */
  drainage: string | null;
  /** Typical slope of the map unit, percent. */
  slopePct: number | null;
};

const SOURCE: Source = {
  dataset: "USDA NRCS SSURGO soil survey via Soil Data Access",
  provider: "USDA",
  resolution: "soil map units, 1:12,000–1:24,000",
  url: "https://sdmdataaccess.sc.egov.usda.gov/",
};

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);

/** The SQL for one point. Only numbers formatted with toFixed reach it, so nothing but digits, "-" and "." is interpolated. */
function soilQuery(lat: number, lon: number): string {
  const wkt = `point(${Number(lon).toFixed(5)} ${Number(lat).toFixed(5)})`; // WKT is lon first
  return (
    "SELECT TOP 1 mu.mukey, mu.muname, mu.farmlndcl, ma.aws0100wta, ma.hydgrpdcd, ma.drclassdcd, ma.slopegradwta, " +
    "c.compname, c.comppct_r, c.slope_r, " +
    "(SELECT TOP 1 ch.kwfact FROM chorizon ch WHERE ch.cokey=c.cokey ORDER BY ch.hzdept_r) AS kwfact " +
    "FROM mapunit mu JOIN muaggatt ma ON ma.mukey=mu.mukey JOIN component c ON c.mukey=mu.mukey " +
    `WHERE mu.mukey IN (SELECT mukey FROM SDA_Get_Mukey_from_intersection_with_WktWgs84('${wkt}')) ` +
    "AND c.majcompflag='Yes' ORDER BY c.comppct_r DESC"
  );
}

/**
 * Soil for a point in the United States.
 * Source: https://sdmdataaccess.sc.egov.usda.gov/Tabular/post.rest (POST, SQL in a JSON body)
 * Docs: https://sdmdataaccess.sc.egov.usda.gov/WebServiceHelp.aspx
 * Returns "no data" outside the survey area (other countries, some towns and water).
 */
export function fetchSoil(lat: number, lon: number): Promise<Fetched<SoilInfo>> {
  if (!validPoint(lat, lon)) {
    return Promise.resolve(unavailable(SOURCE, "The USDA soil survey needs a valid latitude and longitude."));
  }
  const body = JSON.stringify({ format: "JSON+COLUMNNAME", query: soilQuery(lat, lon) });

  return settle<SoilInfo>(
    SOURCE,
    async () => {
      const json = (await fetchJson("https://sdmdataaccess.sc.egov.usda.gov/Tabular/post.rest", {
        timeoutMs: 9000,
        method: "POST",
        body,
        headers: { "content-type": "application/json" },
      })) as { Table?: unknown } | null;
      const table = json?.Table;
      if (!Array.isArray(table) || table.length < 2) return null;
      const header = table[0];
      const row = table[1];
      if (!Array.isArray(header) || !Array.isArray(row)) return null;
      const at = (name: string): unknown => row[header.indexOf(name)];

      const mapUnit = str(at("muname"));
      if (!mapUnit) return null;
      const awsCm = num(at("aws0100wta"));
      const slope = num(at("slopegradwta")) ?? num(at("slope_r"));
      return {
        mapUnit,
        component: str(at("compname")),
        farmlandClass: str(at("farmlndcl")),
        kFactor: num(at("kwfact")),
        awsMm: awsCm === null ? null : Math.round(awsCm * 10 * 10) / 10,
        hydGroup: str(at("hydgrpdcd")),
        drainage: str(at("drclassdcd")),
        slopePct: slope,
      };
    },
    "The USDA soil survey",
  );
}
