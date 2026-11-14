// View maths for the welcome map: fitting, the zoom between two views, and small geometry
// helpers. Pure functions, no React. Everything is drawn through the shared makeProjection, so
// the welcome map lines up with every other Exo Crop map.

import { makeProjection, type Bbox, type LonLat, type Projection } from "@/components/shared/geo/projection";

export type Size = { w: number; h: number };
export type Rect = { x: number; y: number; w: number; h: number };

/** What sits at the centre of the frame, and how many pixels one degree of latitude takes. */
export type View = { lon: number; lat: number; scale: number };

const RAD = Math.PI / 180;

/** The view that fits `bbox` in the frame with `padding` px to spare (the same fit as makeProjection). */
export function fitView(bbox: Bbox, size: Size, padding: number): View {
  const fitted = makeProjection(bbox, size.w, size.h, padding);
  const lon = (bbox.west + bbox.east) / 2;
  const lat = (bbox.south + bbox.north) / 2;
  return { lon, lat, scale: fitted.project([lon, lat])[1] - fitted.project([lon, lat + 1])[1] };
}

/**
 * The shared projection for a view. The bbox handed to makeProjection has exactly the frame's
 * shape, so the fit is exact: the bbox edges are the frame edges.
 */
export function projectionFor(view: View, size: Size): Projection {
  const halfLat = size.h / (2 * view.scale);
  const halfLon = size.w / (2 * view.scale * Math.cos(view.lat * RAD));
  return makeProjection(
    { west: view.lon - halfLon, east: view.lon + halfLon, south: view.lat - halfLat, north: view.lat + halfLat },
    size.w,
    size.h,
    0,
  );
}

/** Pixels per degree of latitude for any projection built by makeProjection. */
export function pxPerDegree(projection: Projection): number {
  const { west, south } = projection.bbox;
  return projection.project([west, south])[1] - projection.project([west, south + 1])[1];
}

export function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * The view part-way (`e`, 0 to 1) between two views. The scale changes geometrically, so the zoom
 * feels even, and the centre of the closer view glides in a straight line on screen, so the place
 * you are heading for never leaves the frame.
 */
export function interpolateView(a: View, b: View, e: number): View {
  if (e <= 0) return a;
  if (e >= 1) return b;
  const scale = a.scale * Math.pow(b.scale / a.scale, e);
  const zoomingIn = b.scale >= a.scale;
  const anchor = zoomingIn ? b : a;
  const wide = zoomingIn ? a : b;
  // Where the anchor sits in the wider view, in pixels from the centre of the frame.
  const dx = (anchor.lon - wide.lon) * Math.cos(wide.lat * RAD) * wide.scale;
  const dy = -(anchor.lat - wide.lat) * wide.scale;
  const share = zoomingIn ? 1 - e : e;
  const lat = anchor.lat + (dy * share) / scale;
  const lon = anchor.lon - (dx * share) / (Math.cos(lat * RAD) * scale);
  return { lon, lat, scale };
}

// ---------------------------------------------------------------------------
// Geometry

type Ring = readonly (readonly number[])[];

/** Area centroid of a ring of [lon, lat] points (the mean of the points when the ring has no area). */
export function ringCentroid(ring: Ring): LonLat {
  const [ox, oy] = ring[0];
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const x0 = ring[j][0] - ox;
    const y0 = ring[j][1] - oy;
    const x1 = ring[i][0] - ox;
    const y1 = ring[i][1] - oy;
    const cross = x0 * y1 - x1 * y0;
    area += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  if (Math.abs(area) < 1e-14) {
    let mx = 0;
    let my = 0;
    for (const p of ring) {
      mx += p[0];
      my += p[1];
    }
    return [mx / ring.length, my / ring.length];
  }
  return [ox + cx / (3 * area), oy + cy / (3 * area)];
}

/** Is [lon, lat] inside the ring? (Ray casting.) */
export function pointInRing(lon: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function ringBounds(ring: Ring): Bbox {
  let west = Infinity;
  let east = -Infinity;
  let south = Infinity;
  let north = -Infinity;
  for (const [lon, lat] of ring) {
    if (lon < west) west = lon;
    if (lon > east) east = lon;
    if (lat < south) south = lat;
    if (lat > north) north = lat;
  }
  return { west, south, east, north };
}

/** A geographic bbox as a rectangle on screen (the projection keeps north up, so this is exact). */
export function screenRect(projection: Projection, bbox: Bbox): Rect {
  const [x0, y0] = projection.project([bbox.west, bbox.north]);
  const [x1, y1] = projection.project([bbox.east, bbox.south]);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function rectsTouch(a: Rect, b: Rect, gap = 0): boolean {
  return a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
}

export function rectAround(x: number, y: number, w: number, h: number): Rect {
  return { x: x - w / 2, y: y - h / 2, w, h };
}

// ---------------------------------------------------------------------------
// Map furniture

const KM_PER_MILE = 1.609344;
const NICE_MILES = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100];

export type ScaleBar = { px: number; miles: string; km: string };

/** The longest round number of miles that fits in `maxPx`, with the same length in kilometres. */
export function scaleBar(pxPerKm: number, maxPx = 120): ScaleBar {
  const pxPerMile = pxPerKm * KM_PER_MILE;
  let miles = NICE_MILES[0];
  for (const m of NICE_MILES) if (m * pxPerMile <= maxPx) miles = m;
  const km = miles * KM_PER_MILE;
  return {
    px: miles * pxPerMile,
    miles: `${miles} mi`,
    km: `${km >= 10 ? km.toFixed(0) : km >= 1 ? km.toFixed(1) : km.toFixed(2)} km`,
  };
}

const GRID_STEPS = [2, 1, 0.5, 0.25, 0.1, 0.05, 0.02, 0.01, 0.005];

export type GridLine = { at: number; label: string };

/** Latitude and longitude lines at a round spacing of at least `minGapPx` pixels. */
export function graticule(projection: Projection, minGapPx = 150): { lats: (GridLine & { y: number })[]; lons: (GridLine & { x: number })[] } {
  const perDegree = pxPerDegree(projection);
  let step = GRID_STEPS[0];
  for (const s of GRID_STEPS) if (s * perDegree >= minGapPx) step = s;
  const digits = step >= 1 ? 0 : String(step).split(".")[1].length;
  const { west, east, south, north } = projection.bbox;

  const lats: (GridLine & { y: number })[] = [];
  for (let i = Math.ceil(south / step); i <= Math.floor(north / step); i++) {
    const at = i * step;
    lats.push({ at, y: projection.project([west, at])[1], label: `${Math.abs(at).toFixed(digits)}° ${at >= 0 ? "N" : "S"}` });
  }
  const lons: (GridLine & { x: number })[] = [];
  for (let i = Math.ceil(west / step); i <= Math.floor(east / step); i++) {
    const at = i * step;
    lons.push({ at, x: projection.project([at, south])[0], label: `${Math.abs(at).toFixed(digits)}° ${at >= 0 ? "E" : "W"}` });
  }
  return { lats, lons };
}
