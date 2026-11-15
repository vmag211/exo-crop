// Client wrapper for the backend routes (docs/fable-build-prompt.md section 6). All five routes exist:
// /api/geocode, /api/field, /api/fields (src/lib/fieldLookup.ts), /api/ask and /api/forecast.
//
// Samples are the offline fallback and nothing else. A sample is built from the frozen demo fields,
// carries `mock: true`, and appears ONLY when the route is missing (404 without a JSON body: Next's
// own "no such route" page) or the browser is offline. Whenever a route answers, even with an error
// or "nothing found", the answer is shown as it is and no sample takes its place.
//
// To use only the real routes: set MOCK_WHEN_MISSING to false. That is the one-line switch.
// Every result that did not come from a real route has `mock: true`: the UI must say
// "Sample result" wherever it shows one.

import { approximateOutline, type LonLat } from "@/components/shared/geo/projection";
import type { Locale } from "@/lib/i18n/locales";
import { translate, type MessageKey } from "@/lib/i18n/translate";
import type { FieldSummary, Source } from "@/lib/types";

export const MOCK_WHEN_MISSING = true;

/**
 * The lookup routes answer within 8 s on the server (they stop waiting on a slow service by then);
 * give them a little longer than that before giving up here.
 */
const TIMEOUT_MS = 11_000;

export type RouteFailure = {
  ok: false;
  /**
   * offline: no network. missing: the route could not be reached at all (its address answered 404 with no JSON).
   * failed: the route, or a service behind it, did not answer or answered with an error.
   * not-found: the route answered and found nothing (no such address, place or field).
   */
  reason: "offline" | "missing" | "failed" | "not-found";
  message: string;
};
export type RouteResult<T> = { ok: true; data: T; mock: boolean } | RouteFailure;

export type GeocodeMatch = { label: string; lat: number; lon: number };

export type CsbField = {
  /**
   * A 15-digit USDA Crop Sequence Boundaries id when `outlineKind` is "csb" and the boundary came from USDA.
   * Otherwise only a stable key for the list (the field id): show it as a USDA id only when it is 15 digits.
   */
  csbid: string;
  /** Absent when no service has the field's size (a point with no boundary on file). */
  acres?: number;
  county: string;
  /** GeoJSON Polygon. For outlineKind "point" it is an approximate square, not a boundary. */
  outline: { type: "Polygon"; coordinates: LonLat[][] };
  cropHistory?: { year: number; crop: string }[];
  /**
   * The id the workspace opens: a frozen field slug (data/fields/<id>.json) or a live field id
   * (src/lib/fieldId.ts, "p-34980-n80470"). Present on every real answer; absent only on samples
   * built from a demo field with no acreage on file.
   */
  fieldId?: string;
  /** The point the field is analysed at (a boundary's centre, or the point that was searched). */
  lat?: number;
  lon?: number;
  /** "csb" is a real USDA field boundary; "point" is a square that only marks the spot. */
  outlineKind?: "csb" | "point";
  /** One plain sentence about the outline, such as why there is no boundary. Show it next to the outline. */
  outlineNote?: string;
  /** Growing region key, when the backend knows it. */
  region?: string;
  country?: string;
  /** State, department or province. */
  admin?: string;
  /** True when this is one of the frozen demo fields (it works offline). */
  frozen?: boolean;
  /** Where the boundary came from, when it came from a dataset. */
  source?: Source;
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
  missing: "Field search could not be reached from this page. The example fields below still work.",
  failed: "The search did not answer in time. Try again, or open an example field below.",
  "not-found": "We could not find that. Check the spelling, add a town or state, or open an example field below.",
};

const ASK_OFFLINE = "Live answers need internet. Try a suggested question.";
const ASK_FAILED = "We could not get an answer just now. Try a suggested question.";

/** The generic English sentences of this file, and the message that translates each one. */
const GENERIC_MESSAGE: Record<string, MessageKey> = {
  [FAIL.offline]: "shared.routes.offline",
  [FAIL.missing]: "shared.routes.missing",
  [FAIL.failed]: "shared.routes.failed",
  [FAIL["not-found"]]: "shared.routes.notFound",
  [ASK_OFFLINE]: "shared.routes.askOffline",
  [ASK_FAILED]: "shared.routes.askFailed",
};

/**
 * The words to show for a failed route call (a RouteFailure, or a failed AskResult) in the given
 * language. The generic sentences are translated; a sentence the server wrote itself is shown as it came.
 */
export function failureMessage(failure: { message: string }, locale: Locale = "en"): string {
  const key = GENERIC_MESSAGE[failure.message];
  return key ? translate(locale, key) : failure.message;
}

const fail = (reason: RouteFailure["reason"], message?: string): RouteFailure => ({
  ok: false,
  reason,
  message: message ?? FAIL[reason],
});

/** The plain sentence a route put in its { error: { message } } body, when it did. */
function serverMessage(body: Json | null): string | undefined {
  const error = body?.error;
  if (!error || typeof error !== "object") return undefined;
  const { message } = error as { message?: unknown };
  return typeof message === "string" && message.trim() !== "" ? message.trim() : undefined;
}

/**
 * `specific` names the 404 codes whose server message beats the generic one (for example "not_land":
 * "That point looks like open water. Pick a spot on land."). A plain "not_found" keeps the generic words,
 * which add what to try next.
 */
async function call<T>(
  url: string,
  pick: (body: Json) => T | null,
  mock: () => T | null,
  specific: readonly string[] = [],
): Promise<RouteResult<T>> {
  const res = await getJson(url);
  const sample = (): RouteResult<T> | null => {
    const data = MOCK_WHEN_MISSING ? mock() : null;
    return data ? { ok: true, data, mock: true } : null;
  };
  if (res === "offline") {
    // Offline the sample still works, so the welcome page is never a dead end in the demo.
    return sample() ?? fail("offline");
  }
  // A 404 without a JSON body is Next's own "no such route" page: the route cannot be reached.
  if (res.status === 404 && !res.body) return sample() ?? fail("missing");
  if (res.status === 404) {
    const code = (res.body?.error as { code?: unknown } | undefined)?.code;
    return fail("not-found", typeof code === "string" && specific.includes(code) ? serverMessage(res.body) : undefined);
  }
  if (res.status === 0 || res.status >= 400 || !res.body) {
    // The routes word their own 400 and 502 answers for a grower ("The place search did not answer ...").
    return fail("failed", res.status >= 400 ? serverMessage(res.body) : undefined);
  }
  const data = pick(res.body);
  return data ? { ok: true, data, mock: false } : fail("failed");
}

// ---------------------------------------------------------------------------
// Samples (offline fallback only: used while a route is missing or the browser is offline). Built from the demo fields.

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

/**
 * GET /api/geocode?q=<text> -> { matches: [{ label, lat, lon }] }.
 * A US street address (US Census), a place name anywhere (Open-Meteo), or "lat, lon".
 */
export function geocode(q: string, demo: DemoFields, locale: Locale = "en"): Promise<RouteResult<GeocodeMatch[]>> {
  return call(
    `/api/geocode?q=${encodeURIComponent(q)}`,
    (b) => (Array.isArray(b.matches) ? (b.matches as GeocodeMatch[]) : null),
    () => {
      const needle = q.trim().toLowerCase();
      const words = needle.split(/[\s,]+/).filter((w) => w.length > 2 && !GEOCODE_STOPWORDS.has(w));
      const hits = demo.filter((f) => words.some((w) => f.county.toLowerCase().includes(w)));
      return (hits.length ? hits : demo).map((f) => ({ label: translate(locale, "shared.routes.nearSample", { county: f.county }), lat: f.lat, lon: f.lon }));
    },
  );
}

/**
 * GET /api/field?lat=&lon= -> { field }. A frozen demo field within 2 km, a USDA field boundary (Minnesota),
 * or any point on land. A point in open water answers "not-found" with a message that says so.
 */
export function fieldAt(lat: number, lon: number, demo: DemoFields): Promise<RouteResult<CsbField>> {
  return call(
    `/api/field?lat=${lat}&lon=${lon}`,
    (b) => (b.field as CsbField | undefined) ?? null,
    () => {
      const nearest = [...demo].sort((a, b) => km(lat, lon, a.lat, a.lon) - km(lat, lon, b.lat, b.lon))[0];
      return nearest ? sampleField(nearest) : null;
    },
    ["not_land"],
  );
}

/** GET /api/field?id=<id> -> { field }. A 15-digit USDA CSB id (also a frozen slug or a live field id). */
export function fieldById(csbid: string): Promise<RouteResult<CsbField>> {
  return call(
    `/api/field?id=${encodeURIComponent(csbid)}`,
    (b) => (b.field as CsbField | undefined) ?? null,
    () => null,
    ["field_not_found"],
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

/** POST /api/ask { fieldId, question, context?, lang? }. fieldId is a frozen slug or a live field id; lang is the answer language. */
export async function ask(fieldId: string, question: string, context?: string, lang: "en" | "es" = "en"): Promise<AskResult> {
  const offline = { ok: false, reason: "offline", message: ASK_OFFLINE } as const;
  try {
    const res = await fetch("/api/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(context ? { fieldId, question, context, lang } : { fieldId, question, lang }),
      signal: AbortSignal.timeout(30_000),
    });
    const body = (await res.json().catch(() => null)) as (AskAnswer & { error?: { message?: string } }) | null;
    if (res.ok && body?.answer) return { ok: true, data: body };
    if (res.status === 503) return { ok: false, reason: "unavailable", message: body?.error?.message ?? offline.message };
    return {
      ok: false,
      reason: "failed",
      message: body?.error?.message ?? ASK_FAILED,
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

/** GET /api/forecast?fieldId= ; null when neither the live forecast nor a snapshot is available. fieldId is a frozen slug or a live field id. */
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
