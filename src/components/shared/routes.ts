// Client wrapper for the backend routes in docs/fable-build-prompt.md section 6.
// /api/ask and /api/forecast exist. /api/geocode, /api/field and /api/fields are still to be
// added by the backend owner, so each call tries the real route first and, when the route is
// missing (404) and MOCK_WHEN_MISSING is on, answers with a clearly marked sample instead.
//
// To use only the real routes: set MOCK_WHEN_MISSING to false. That is the one-line switch.
// Every result that did not come from a real route has `mock: true`: the UI must say
// "Sample result" wherever it shows one.

import { approximateOutline, type LonLat } from "@/components/shared/geo/projection";
import type { FieldSummary, Source } from "@/lib/types";

export const MOCK_WHEN_MISSING = true;

/** These routes can take about 5 s; give up a little after that. */
const TIMEOUT_MS = 8000;

export type RouteFailure = {
  ok: false;
  /** offline: no network. missing: route not built yet. failed: the route answered with an error. */
  reason: "offline" | "missing" | "failed" | "not-found";
  message: string;
};
export type RouteResult<T> = { ok: true; data: T; mock: boolean } | RouteFailure;

export type GeocodeMatch = { label: string; lat: number; lon: number };

export type CsbField = {
  /** 15-digit USDA Crop Sequence Boundaries id. */
  csbid: string;
  /** Absent only on sample results built from a demo field with no acreage on file. */
  acres?: number;
  county: string;
  /** GeoJSON Polygon. */
  outline: { type: "Polygon"; coordinates: LonLat[][] };
  cropHistory?: { year: number; crop: string }[];
  /**
   * Frontend-only: the Exo Crop field id (data/fields/<id>.json) when this field has been
   * analysed. The backend contract has no such key yet (see the note for the lead in the report);
   * without it a looked-up field cannot be opened in the workspace.
   */
  fieldId?: string;
};

type Json = Record<string, unknown>;

async function getJson(url: string): Promise<{ status: number; body: Json | null } | "offline"> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "offline";
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: "application/json" } });
    const isJson = res.headers.get("content-type")?.includes("json");
    return { status: res.status, body: isJson ? ((await res.json()) as Json) : null };
  } catch {
    return typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : { status: 0, body: null };
  }
}

const FAIL: Record<RouteFailure["reason"], string> = {
  offline: "You are offline, so we can't search right now. The example fields below work without internet.",
  missing: "Field search is not connected yet. The example fields below show everything Exo Crop does.",
  failed: "The search did not answer in time. Try again, or open an example field below.",
  "not-found": "We could not find that. Check the spelling, or open an example field below.",
};
const fail = (reason: RouteFailure["reason"]): RouteFailure => ({ ok: false, reason, message: FAIL[reason] });

async function call<T>(url: string, pick: (body: Json) => T | null, mock: () => T | null): Promise<RouteResult<T>> {
  const res = await getJson(url);
  const sample = (): RouteResult<T> => {
    const data = MOCK_WHEN_MISSING ? mock() : null;
    return data ? { ok: true, data, mock: true } : fail("missing");
  };
  if (res === "offline") {
    // Offline the sample still works, so the welcome page is never a dead end in the demo.
    const data = MOCK_WHEN_MISSING ? mock() : null;
    return data ? { ok: true, data, mock: true } : fail("offline");
  }
  // A 404 without a JSON body is Next's own "no such route" page: the route is not built yet.
  if (res.status === 404 && !res.body) return sample();
  if (res.status === 404) return fail("not-found");
  if (res.status === 0 || res.status >= 400 || !res.body) return fail("failed");
  const data = pick(res.body);
  return data ? { ok: true, data, mock: false } : fail("failed");
}

// ---------------------------------------------------------------------------
// Samples (used only while the real routes are missing). Built from the demo fields.

function sampleField(f: FieldSummary & { acres?: number }): CsbField {
  const acres = f.acres;
  return {
    // Not a real CSB id: the "sample" prefix makes that obvious if it is ever shown.
    csbid: `sample-${f.id}`,
    acres,
    county: f.county,
    outline: { type: "Polygon", coordinates: approximateOutline(f.lat, f.lon, acres ?? 40) },
    fieldId: f.id,
  };
}

const km = (aLat: number, aLon: number, bLat: number, bLon: number) =>
  Math.hypot((aLat - bLat) * 111, (aLon - bLon) * 111 * Math.cos((aLat * Math.PI) / 180));

/** The demo fields are passed in by the caller (they come from data/fields/index.json). */
export type DemoFields = readonly (FieldSummary & { acres?: number })[];

// ---------------------------------------------------------------------------
// Routes

/** Words every address shares: they must not make the sample geocoder match every county. */
const GEOCODE_STOPWORDS = new Set(["county", "north", "carolina", "road", "farm", "the"]);

/** GET /api/geocode?q=<address> -> { matches: [{ label, lat, lon }] } (US Census Geocoder). */
export function geocode(q: string, demo: DemoFields): Promise<RouteResult<GeocodeMatch[]>> {
  return call(
    `/api/geocode?q=${encodeURIComponent(q)}`,
    (b) => (Array.isArray(b.matches) ? (b.matches as GeocodeMatch[]) : null),
    () => {
      const needle = q.trim().toLowerCase();
      const words = needle.split(/[\s,]+/).filter((w) => w.length > 2 && !GEOCODE_STOPWORDS.has(w));
      const hits = demo.filter((f) => words.some((w) => f.county.toLowerCase().includes(w)));
      return (hits.length ? hits : demo).map((f) => ({ label: `Near ${f.county} (sample match)`, lat: f.lat, lon: f.lon }));
    },
  );
}

/** GET /api/field?lat=&lon= -> { field } (USDA Crop Sequence Boundaries). */
export function fieldAt(lat: number, lon: number, demo: DemoFields): Promise<RouteResult<CsbField>> {
  return call(
    `/api/field?lat=${lat}&lon=${lon}`,
    (b) => (b.field as CsbField | undefined) ?? null,
    () => {
      const nearest = [...demo].sort((a, b) => km(lat, lon, a.lat, a.lon) - km(lat, lon, b.lat, b.lon))[0];
      return nearest ? sampleField(nearest) : null;
    },
  );
}

/** GET /api/field?id=<csbid> -> { field }. CSB ids are 15-digit strings. */
export function fieldById(csbid: string): Promise<RouteResult<CsbField>> {
  return call(
    `/api/field?id=${encodeURIComponent(csbid)}`,
    (b) => (b.field as CsbField | undefined) ?? null,
    () => null,
  );
}

/** GET /api/fields?bbox=<w,s,e,n> -> { fields } for the nearby outlines on the welcome map. */
export function fieldsInBbox(
  bbox: { west: number; south: number; east: number; north: number },
  demo: DemoFields,
): Promise<RouteResult<CsbField[]>> {
  return call(
    `/api/fields?bbox=${[bbox.west, bbox.south, bbox.east, bbox.north].join(",")}`,
    (b) => (Array.isArray(b.fields) ? (b.fields as CsbField[]) : null),
    () => {
      const inside = demo.filter((f) => f.lon >= bbox.west && f.lon <= bbox.east && f.lat >= bbox.south && f.lat <= bbox.north);
      return inside.map(sampleField);
    },
  );
}

// ---------------------------------------------------------------------------
// Existing routes

export type AskAnswer = {
  mode: "live" | "saved";
  answer: string;
  sources: Source[];
  label: string;
  matchedQuestion?: string;
};
export type AskResult = { ok: true; data: AskAnswer } | { ok: false; reason: "offline" | "unavailable" | "failed"; message: string };

/** POST /api/ask { fieldId, question, context? } */
export async function ask(fieldId: string, question: string, context?: string): Promise<AskResult> {
  const offline = { ok: false, reason: "offline", message: "Live answers need internet. Try a suggested question." } as const;
  try {
    const res = await fetch("/api/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(context ? { fieldId, question, context } : { fieldId, question }),
      signal: AbortSignal.timeout(30_000),
    });
    const body = (await res.json().catch(() => null)) as (AskAnswer & { error?: { message?: string } }) | null;
    if (res.ok && body?.answer) return { ok: true, data: body };
    if (res.status === 503) return { ok: false, reason: "unavailable", message: body?.error?.message ?? offline.message };
    return {
      ok: false,
      reason: "failed",
      message: body?.error?.message ?? "We could not get an answer just now. Try a suggested question.",
    };
  } catch {
    return offline;
  }
}

export type Forecast = {
  fieldId: string;
  mode: "live" | "snapshot";
  fetchedAt: string | null;
  source: Source;
  dates: string[];
  vars: Record<string, (number | null)[]>;
  units: Record<string, string>;
};

/** GET /api/forecast?fieldId= ; null when neither the live forecast nor a snapshot is available. */
export async function forecast(fieldId: string): Promise<Forecast | null> {
  try {
    const res = await fetch(`/api/forecast?fieldId=${encodeURIComponent(fieldId)}`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const body = (await res.json()) as Forecast;
    return Array.isArray(body.dates) ? body : null;
  } catch {
    return null;
  }
}
