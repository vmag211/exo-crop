// GET /api/field-analysis?lat=&lon=[&name=]: the full live analysis of one point on Earth.
// 200 { field, scenarios }: a Field (src/lib/types.ts) with an honest `_meta`, and the nine climate scenarios.
//   x-exo-incomplete: 1   when NASA POWER did not answer (the climate findings then read "Not enough data").
// 400 { error: { code: "bad_point" } }   lat or lon missing or out of range
// 404 { error: { code: "not_land" } }    open water or beyond 66 degrees of latitude: no farmland analysis
// 502 { error: { code: "analysis_failed" } }  something broke inside the analysis (a bug, not a service being down)
// The analysis calls public NASA, USDA, Open-Meteo, US Census and OpenStreetMap services and is cached per point
// (src/lib/live/analyze.ts). The freeze script (scripts/) uses this route to write data/fields/<id>.json.

import type { NextRequest } from "next/server";

import { analyzeLivePoint } from "@/lib/live";

// A first analysis calls about ten public services, some of them slow.
export const maxDuration = 60;

const MAX_NAME = 80;
const NO_STORE = { "Cache-Control": "no-store" };

function error(status: number, code: string, message: string, headers: Record<string, string> = {}) {
  return Response.json({ error: { code, message } }, { status, headers: { ...NO_STORE, ...headers } });
}

/** A query value as a finite number; null for a missing, blank or non-numeric one ("" must not become 0). */
function numberParam(value: string | null): number | null {
  if (value === null || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const lat = numberParam(params.get("lat"));
  const lon = numberParam(params.get("lon"));
  if (lat === null || lon === null || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return error(
      400,
      "bad_point",
      "Pass ?lat=<-90 to 90>&lon=<-180 to 180>, for example ?lat=42.03&lon=-93.45.",
    );
  }
  const rawName = params.get("name");
  const name = rawName ? rawName.replace(/\s+/g, " ").trim().slice(0, MAX_NAME).trim() : "";

  let analysis;
  try {
    analysis = await analyzeLivePoint(lat, lon);
  } catch (err) {
    console.error("[api/field-analysis] analysis failed:", err);
    return error(502, "analysis_failed", "The analysis of this point failed. Try again in a moment.");
  }
  if (!analysis) {
    return error(404, "not_land", "No farmland data for this point (open water or polar).");
  }

  const { field, scenarios } = analysis;
  const incomplete = (field._meta?.sourcesUnavailable ?? []).some((dataset) => /POWER/i.test(dataset));
  return Response.json(
    { field: name ? { ...field, name } : field, scenarios },
    { headers: { ...NO_STORE, ...(incomplete ? { "x-exo-incomplete": "1" } : {}) } },
  );
}
