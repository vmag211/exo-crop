// GET /api/field?lat=&lon=  or  GET /api/field?id=: the field at a point, for the welcome search.
// 200 { field } with { csbid, acres?, county, outline, cropHistory?, fieldId, lat, lon, outlineKind, outlineNote?,
//                      region?, country?, admin?, frozen?, source? } (see CsbFieldResponse in src/lib/fieldLookup.ts)
// 400 bad lat/lon or id · 404 { error: { code: "not_land" | "field_not_found" } } · 502 a service did not answer
//
// ?id= is a 15-digit USDA Crop Sequence Boundaries id, a frozen field slug ("union-corn") or a live field id
// ("p-34980-n80470", see src/lib/fieldId.ts). This is a quick lookup (8 s at most): the full analysis is loadField.
// Sources: USDA NASS Crop Sequence Boundaries, Census and OpenStreetMap place names, USDA CropScape (the last
// crops), all called from src/lib/live/sources through the cached helpers in src/lib/fieldLookup.ts.

import type { NextRequest } from "next/server";

import { parseLiveFieldId } from "@/lib/fieldId";
import { lookupByCsbId, lookupByFrozenId, lookupByPoint, type LookupOutcome } from "@/lib/fieldLookup";

const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const NUMBER = /^[+-]?\d+(?:\.\d+)?$/;

/** A coordinate from the query string; null when it is missing, not a plain number, or out of range. */
function coordinate(raw: string | null, limit: number): number | null {
  if (raw === null || !NUMBER.test(raw.trim())) return null;
  const value = Number(raw);
  return Number.isFinite(value) && Math.abs(value) <= limit ? value : null;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const rawId = params.get("id");

  if (rawId !== null) {
    const id = rawId.trim();
    if (/^\d{15}$/.test(id)) return respond(await lookupByCsbId(id));
    const live = parseLiveFieldId(id);
    if (live) return respond(await lookupByPoint(live.lat, live.lon, { keepId: id }));
    if (SAFE_ID.test(id)) return respond(await lookupByFrozenId(id));
    return Response.json(
      { error: { code: "bad_id", message: "Pass a 15-digit USDA field id, or an Exo Crop field id such as union-corn." } },
      { status: 400 },
    );
  }

  const lat = coordinate(params.get("lat"), 90);
  const lon = coordinate(params.get("lon"), 180);
  if (lat === null || lon === null) {
    return Response.json(
      { error: { code: "bad_point", message: "Pass ?lat= and ?lon= as numbers, for example ?lat=34.98&lon=-80.47." } },
      { status: 400 },
    );
  }
  return respond(await lookupByPoint(lat, lon));
}

function respond(outcome: LookupOutcome) {
  if (!outcome.ok) {
    return Response.json({ error: { code: outcome.code, message: outcome.message } }, { status: outcome.status });
  }
  return Response.json(
    { field: outcome.field },
    { headers: { "Cache-Control": outcome.cacheable ? "public, s-maxage=3600, stale-while-revalidate=86400" : "no-store" } },
  );
}
