// GET /api/fields?bbox=<w,s,e,n>: the fields drawn around a spot on the welcome map.
// 200 { fields, boundaries } where fields are the same shape as /api/field (no cropHistory), and boundaries says
//     whether USDA boundaries were part of the answer: "usda" | "none" | "unavailable" | "outside" | "too-large".
//     "Nothing here" is an empty array, never an error.
// 400 { error: { code: "bad_bbox" } } unless the box is four finite numbers with west < east and south < north.
//
// Frozen demo fields inside the box always come back (as approximate squares, or their boundary when the file has
// one). When the box touches the covered area (Minnesota) and is at most 0.3 degrees a side, USDA Crop Sequence
// Boundaries (up to 150) come back too. Source: https://www.nass.usda.gov/Research_and_Science/Crop-Sequence-Boundaries/index.php
// through src/lib/live/sources/csb.ts.

import type { NextRequest } from "next/server";

import { fieldsInBox } from "@/lib/fieldLookup";

const NUMBER = /^[+-]?\d+(?:\.\d+)?$/;

function parseBbox(raw: string | null): { w: number; s: number; e: number; n: number } | null {
  if (!raw) return null;
  const parts = raw.split(",").map((p) => p.trim());
  if (parts.length !== 4 || !parts.every((p) => NUMBER.test(p))) return null;
  const [w, s, e, n] = parts.map(Number);
  if (![w, s, e, n].every(Number.isFinite)) return null;
  if (Math.abs(w) > 180 || Math.abs(e) > 180 || Math.abs(s) > 90 || Math.abs(n) > 90) return null;
  if (w >= e || s >= n) return null;
  return { w, s, e, n };
}

export async function GET(request: NextRequest) {
  const box = parseBbox(request.nextUrl.searchParams.get("bbox"));
  if (!box) {
    return Response.json(
      { error: { code: "bad_bbox", message: "Pass ?bbox=west,south,east,north in degrees, for example ?bbox=-95.05,44.72,-94.95,44.78." } },
      { status: 400 },
    );
  }
  const { fields, boundaries } = await fieldsInBox(box.w, box.s, box.e, box.n);
  return Response.json(
    { fields, boundaries },
    // A failed boundary lookup must not be remembered at the CDN.
    { headers: { "Cache-Control": boundaries === "unavailable" ? "no-store" : "public, s-maxage=3600, stale-while-revalidate=86400" } },
  );
}
