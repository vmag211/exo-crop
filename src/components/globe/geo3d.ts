// Pure globe geometry: no imports, no DOM, no WebGL, so it runs under plain `node geo3d.ts` as
// well as in the browser. The renderer, the interactive globe and the descent all share it.
//
// Conventions (the same ones renderer.ts documents):
// - Sphere point for (lat, lon): x = cos(lat) sin(lon), y = sin(lat), z = cos(lat) cos(lon).
// - The view puts (view.lat, view.lon) at the centre: rotation M = Rx(lat) * Ry(-lon).
// - Camera at (0, 0, dist) looking down -z. Earth radius is 1.

export type EarthView = {
  /** Longitude and latitude (degrees) at the centre of the view. */
  lon: number;
  lat: number;
  /** Camera distance from the Earth's centre, in Earth radii (> 1). */
  dist: number;
  /** Vertical field of view, degrees. */
  fovY: number;
};

export type ScreenPoint = { x: number; y: number; visible: boolean; facing: number };

const DEG = Math.PI / 180;

/** Fill `out` (column-major mat3) with Rx(lat) * Ry(-lon). */
export function writeRotation(out: Float32Array, lonDeg: number, latDeg: number): void {
  const b = -lonDeg * DEG;
  const a = latDeg * DEG;
  const cb = Math.cos(b);
  const sb = Math.sin(b);
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  // Rows: [cb, 0, sb], [sa*sb, ca, -sa*cb], [-ca*sb, sa, ca*cb]; stored by column.
  out[0] = cb;
  out[1] = sa * sb;
  out[2] = -ca * sb;
  out[3] = 0;
  out[4] = ca;
  out[5] = sa;
  out[6] = sb;
  out[7] = -sa * cb;
  out[8] = ca * cb;
}

/**
 * Where (lat, lon) lands on a cssWidth x cssHeight canvas for `view`, written into `out`.
 * `facing` is how far the point is in front of the horizon (0 at the limb, 1 at the centre).
 */
export function projectToScreen(
  lat: number,
  lon: number,
  view: EarthView,
  cssWidth: number,
  cssHeight: number,
  out: ScreenPoint,
): ScreenPoint {
  const la = lat * DEG;
  const lo = lon * DEG;
  const px = Math.cos(la) * Math.sin(lo);
  const py = Math.sin(la);
  const pz = Math.cos(la) * Math.cos(lo);
  const b = -view.lon * DEG;
  const a = view.lat * DEG;
  const cb = Math.cos(b);
  const sb = Math.sin(b);
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const x = cb * px + sb * pz;
  const y = sa * sb * px + ca * py - sa * cb * pz;
  const z = -ca * sb * px + sa * py + ca * cb * pz;
  // Visible when the camera is above the point's tangent plane: dot(p, cam - p) > 0, |p| = 1.
  const horizon = 1 / view.dist;
  out.visible = z > horizon;
  out.facing = Math.max(0, (z - horizon) / (1 - horizon));
  const f = 1 / Math.tan((view.fovY * DEG) / 2);
  const aspect = cssWidth / cssHeight;
  const w = view.dist - z;
  out.x = ((x * f) / aspect / w + 1) * 0.5 * cssWidth;
  out.y = (1 - (y * f) / w) * 0.5 * cssHeight;
  return out;
}

/** Screen radius of the Earth's disk in CSS px for a canvas `cssHeight` tall. */
export function diskRadius(view: EarthView, cssHeight: number): number {
  const s = 1 / view.dist;
  const t = s / Math.sqrt(Math.max(1e-6, 1 - s * s));
  return (t / Math.tan((view.fovY * DEG) / 2)) * 0.5 * cssHeight;
}

/** Longitude folded into [-180, 180). */
export function normLon(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

/** Central angle between two points, in degrees (haversine). */
export function greatCircleDeg(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const la = aLat * DEG;
  const lb = bLat * DEG;
  const dLat = (bLat - aLat) * DEG;
  const dLon = (bLon - aLon) * DEG;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la) * Math.cos(lb) * Math.sin(dLon / 2) ** 2;
  return (2 * Math.asin(Math.min(1, Math.sqrt(h)))) / DEG;
}

/** "13.30° N, 87.19° W": two decimals and hemisphere letters. */
export function formatLatLon(lat: number, lon: number, westLetter = "W"): string {
  const la = Math.round(lat * 100) / 100;
  const lo = Math.round(normLon(lon) * 100) / 100;
  return `${Math.abs(la).toFixed(2)}° ${la < 0 ? "S" : "N"}, ${Math.abs(lo).toFixed(2)}° ${lo < 0 ? westLetter : "E"}`;
}

/**
 * The (lat, lon) under a pixel: the exact inverse of projectToScreen. A ray from the camera
 * (0, 0, dist) through the pixel is intersected with the unit sphere (nearest hit), then the
 * view rotation is undone. Returns null when the pixel misses the Earth.
 */
export function pickLatLon(
  view: EarthView,
  cssW: number,
  cssH: number,
  x: number,
  y: number,
): { lat: number; lon: number } | null {
  if (!(cssW > 0) || !(cssH > 0)) return null;
  const f = 1 / Math.tan((view.fovY * DEG) / 2);
  const aspect = cssW / cssH;
  const ndcX = (2 * x) / cssW - 1;
  const ndcY = 1 - (2 * y) / cssH;
  // Ray direction in view space (the camera looks down -z): origin (0, 0, dist).
  const dx = (ndcX * aspect) / f;
  const dy = ndcY / f;
  const dz = -1;
  // |o + t d|^2 = 1 with o = (0, 0, dist): a t^2 + 2 b t + c = 0.
  const a = dx * dx + dy * dy + dz * dz;
  const b = view.dist * dz;
  const c = view.dist * view.dist - 1;
  const disc = b * b - a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / a;
  const vx = t * dx;
  const vy = t * dy;
  const vz = view.dist + t * dz;
  // Undo the view rotation: world = M^T * view, M = Rx(lat) * Ry(-lon).
  const sb = Math.sin(-view.lon * DEG);
  const cb = Math.cos(-view.lon * DEG);
  const sa = Math.sin(view.lat * DEG);
  const ca = Math.cos(view.lat * DEG);
  const wx = cb * vx + sa * sb * vy - ca * sb * vz;
  const wy = ca * vy + sa * vz;
  const wz = sb * vx - sa * cb * vy + ca * cb * vz;
  return { lat: Math.asin(Math.max(-1, Math.min(1, wy))) / DEG, lon: normLon(Math.atan2(wx, wz) / DEG) };
}
