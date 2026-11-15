// GET /api/geocode?q=<text>: what a grower typed (coordinates, a US street address, a place name anywhere)
// to points on the map.
// 200 { matches: [{ label, lat, lon }] } (up to six, nearest duplicates merged)
// 400 { error: { code: "bad_query", message } }                  q is missing, or not 2 to 200 characters
// 404 { error: { code: "not_found", message }, matches: [] }      the searches ran and found nothing
// 502 { error }                                                   a search did not answer, so "nothing" is not certain
//
// Sources (via src/lib/live/sources/geocode.ts): the US Census geocoder for US addresses
// (https://geocoding.geo.census.gov/geocoder/locations/onelineaddress) and Open-Meteo place names
// (https://geocoding-api.open-meteo.com/v1/search). Neither needs a key. Answers are cached for days.

import type { NextRequest } from "next/server";

import { geocodeCached } from "@/lib/fieldLookup";

const MIN_QUERY = 2;
const MAX_QUERY = 200;

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().replace(/\s+/g, " ");
  if (q.length < MIN_QUERY || q.length > MAX_QUERY) {
    return error(400, "bad_query", `Type ${MIN_QUERY} to ${MAX_QUERY} characters: an address, a town, or a latitude and longitude.`);
  }

  const result = await geocodeCached(q);
  if (result.matches.length > 0) {
    return Response.json(
      { matches: result.matches.map(({ label, lat, lon }) => ({ label, lat, lon })) },
      { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } },
    );
  }
  if (result.failed.length > 0) {
    // A search that did not answer means "no matches" may not be true: say so instead of "not found".
    return error(502, "upstream_unavailable", "The place search did not answer. Try again in a moment.");
  }
  return Response.json(
    { error: { code: "not_found", message: "We could not find that place." }, matches: [] },
    { status: 404, headers: { "Cache-Control": "public, s-maxage=300" } },
  );
}

function error(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status });
}
