// Nearby field outlines for the welcome map: checking what a route returned, turning it into
// shapes that can be drawn, and the plain words the hover card and screen readers use.
// Pure functions, no React. Nothing here guesses: a crop appears only when cropHistory has one.

import { cropLabel, historyParts, type CropKind } from "@/components/shared/crops";
import type { LonLat, Projection } from "@/components/shared/geo/projection";
import type { CsbField, DemoFields } from "@/components/shared/routes";
import { ringBounds, ringCentroid, screenRect, type Rect } from "@/components/welcome/map/view";
import type { Locale } from "@/lib/i18n/locales";
import { makeT, type TFunction } from "@/lib/i18n/translate";

type Ring = LonLat[];

/** An outline that passed checking: its rings are real [lon, lat] numbers. */
export type Outline = {
  csbid: string;
  field: CsbField;
  rings: Ring[];
  /** Area centroid of the outer ring. */
  center: LonLat;
  /** Kilometres from the search point, or 0 when there is none (used to order outlines). */
  distanceKm: number;
};

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** The rings of a GeoJSON Polygon, or null when the shape is not what the contract promises. */
function readRings(field: CsbField): Ring[] | null {
  const outline: unknown = field.outline;
  if (typeof outline !== "object" || outline === null) return null;
  const coordinates: unknown = (outline as { coordinates?: unknown }).coordinates;
  if (!Array.isArray(coordinates) || coordinates.length === 0) return null;
  const rings: Ring[] = [];
  for (const ring of coordinates as unknown[]) {
    // A closed ring has at least four points (the last repeats the first).
    if (!Array.isArray(ring) || ring.length < 4) return null;
    const points: Ring = [];
    for (const point of ring as unknown[]) {
      if (!Array.isArray(point) || !isNumber(point[0]) || !isNumber(point[1])) return null;
      points.push([point[0], point[1]]);
    }
    rings.push(points);
  }
  return rings;
}

/** A lot of outlines is slow to draw and hopeless to tab through: keep the closest ones. */
export const MAX_OUTLINES = 400;

/**
 * The outlines worth drawing, closest to `near` first. Skips anything without a usable id or
 * shape, and repeats of the same id.
 */
export function buildOutlines(
  fields: readonly CsbField[],
  near: { lat: number; lon: number } | null,
  cap = MAX_OUTLINES,
): Outline[] {
  const seen = new Set<string>();
  const outlines: Outline[] = [];
  for (const field of fields) {
    const csbid: unknown = field?.csbid;
    if (typeof csbid !== "string" || csbid === "" || seen.has(csbid)) continue;
    const rings = readRings(field);
    if (!rings) continue;
    seen.add(csbid);
    const center = ringCentroid(rings[0]);
    const distanceKm = near
      ? Math.hypot((center[1] - near.lat) * 111, (center[0] - near.lon) * 111 * Math.cos((near.lat * Math.PI) / 180))
      : 0;
    outlines.push({ csbid, field, rings, center, distanceKm });
  }
  if (near) outlines.sort((a, b) => a.distanceKm - b.distanceKm);
  return outlines.slice(0, cap);
}

// ---------------------------------------------------------------------------
// Words

export type CropPart = { text: string; kind: CropKind | null };

export type FieldInfo = {
  /** "62" or "61.7": the number only, the card adds "acres". Null when the route gave no usable size. */
  acres: string | null;
  county: string;
  /** Last year in cropHistory, or null when there is none. */
  crop: { year: number; parts: CropPart[] } | null;
  /** The USDA field id, unless it is one of our own sample ids. */
  idText: string | null;
  /** True for a sample outline (the route is not built yet): its shape is approximate. */
  sample: boolean;
  /** One sentence for screen readers. */
  summary: string;
};

function formatAcres(acres: unknown): string | null {
  if (!isNumber(acres) || acres <= 0) return null;
  const rounded = acres >= 100 ? Math.round(acres) : Math.round(acres * 10) / 10;
  return rounded.toLocaleString("en-US");
}

/**
 * Passed for a sample outline. The route's sample puts a stand-in size on every field, so for a
 * sample the size can come only from the matching example field, never from the outline itself.
 */
export type SampleInfo = { acres: number | null };

/** The example field a sample outline stands for, and its size when that is known (number only). */
export function sampleInfo(field: CsbField, demos: DemoFields): SampleInfo {
  const id: unknown = field.fieldId;
  const demo = typeof id === "string" ? demos.find((d) => d.id === id) : undefined;
  return { acres: isNumber(demo?.acres) ? demo.acres : null };
}

/** The most recent year in cropHistory, as words; null when the history is missing or empty. */
function lastCrop(history: unknown, locale: Locale): FieldInfo["crop"] {
  if (!Array.isArray(history)) return null;
  let best: { year: number; crop: string } | null = null;
  for (const entry of history as unknown[]) {
    if (typeof entry !== "object" || entry === null) continue;
    const { year, crop } = entry as { year?: unknown; crop?: unknown };
    if (!isNumber(year) || typeof crop !== "string" || crop.trim() === "") continue;
    if (!best || year > best.year) best = { year, crop };
  }
  if (!best) return null;
  // Every part is a line of its own on the card, so each one is in sentence case.
  const parts = historyParts(best.crop).map((part) => ({
    text: cropLabel(part.kind === "dcsoy" ? "double-crop soybean" : part.name, locale),
    kind: part.kind,
  }));
  return { year: best.year, parts };
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** `sample` is set for a sample outline: the size then comes from it, never from `field.acres`. */
export function describeField(
  field: CsbField,
  sample?: SampleInfo,
  t: TFunction = makeT("en"),
  locale: Locale = "en",
): FieldInfo {
  const acres = formatAcres(sample ? sample.acres : field.acres);
  const county = typeof field.county === "string" ? field.county.trim() : "";
  const crop = lastCrop(field.cropHistory, locale);
  const idText = typeof field.csbid === "string" && /^\d{15}$/.test(field.csbid) ? field.csbid : null;
  // The crop parts are separate lines on the card; in a sentence the later ones read on from the first.
  const cropWords = crop
    ? t("welcome.outline.cropWords", {
        year: String(crop.year),
        crops: crop.parts.map((p, i) => (i === 0 ? p.text : lowerFirst(p.text))).join(t("welcome.examples.then")),
      })
    : null;
  const summary = [
    sample ? t("welcome.find.sampleOutline") : null,
    acres ? t("welcome.outline.acres", { acres }) : sample ? null : t("welcome.find.field"),
    county || null,
    cropWords,
  ]
    .filter(Boolean)
    .join(", ");
  return { acres, county, crop, idText, sample: sample !== undefined, summary };
}

// ---------------------------------------------------------------------------
// Drawing

/** An outline in screen pixels for one projection. */
export type Shape = {
  id: string;
  /** SVG path data (all rings; holes are cut with the even-odd rule). */
  d: string;
  /** Screen box, for placing the hover card and the "Selected field" label. */
  rect: Rect;
  /** Where the outline's centre sits on screen, for moving between outlines with the arrow keys. */
  cx: number;
  cy: number;
  summary: string;
};

/**
 * Outlines in screen pixels. Pass the example fields as `sampleOf` when the outlines are sample
 * data, so their screen-reader text says so and takes its size from the example field only.
 */
export function shapesFor(
  outlines: readonly Outline[],
  projection: Projection,
  sampleOf?: DemoFields | null,
  t: TFunction = makeT("en"),
  locale: Locale = "en",
): Shape[] {
  return outlines.map((outline) => {
    const [cx, cy] = projection.project(outline.center);
    return {
      id: outline.csbid,
      d: projection.path(outline.rings),
      rect: screenRect(projection, ringBounds(outline.rings[0])),
      cx,
      cy,
      summary: describeField(outline.field, sampleOf ? sampleInfo(outline.field, sampleOf) : undefined, t, locale).summary,
    };
  });
}

export type Direction = "left" | "right" | "up" | "down";

/** The outline to move to from `fromId` when an arrow key is pressed: the closest one that way. */
export function neighbour(shapes: readonly Pick<Shape, "id" | "cx" | "cy">[], fromId: string, direction: Direction): string | null {
  const from = shapes.find((s) => s.id === fromId);
  if (!from) return null;
  let best: string | null = null;
  let bestCost = Infinity;
  for (const s of shapes) {
    if (s.id === fromId) continue;
    const dx = s.cx - from.cx;
    const dy = s.cy - from.cy;
    const along = direction === "right" ? dx : direction === "left" ? -dx : direction === "down" ? dy : -dy;
    if (along <= 1) continue;
    const across = direction === "left" || direction === "right" ? Math.abs(dy) : Math.abs(dx);
    const cost = along + 2 * across;
    if (cost < bestCost) {
      bestCost = cost;
      best = s.id;
    }
  }
  return best;
}
