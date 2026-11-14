// A tiny map projection for the bundled SVG maps (no map library, no online tiles).
// Equirectangular with a cos(latitude) correction: accurate to well under 1 % across six counties.

export type LonLat = [number, number];
export type Bbox = { west: number; south: number; east: number; north: number };

/** The six Exo Crop counties, with a little margin. */
export const SIX_COUNTY_BBOX: Bbox = { west: -81.2, south: 34.74, east: -79.96, north: 36.12 };

export type Projection = {
  width: number;
  height: number;
  bbox: Bbox;
  project: (p: LonLat) => [number, number];
  /** Screen point back to [lon, lat]. */
  unproject: (x: number, y: number) => LonLat;
  /** SVG path data for polygon rings. */
  path: (rings: readonly (readonly (readonly number[])[])[]) => string;
  /** Pixels per kilometre. */
  pxPerKm: number;
};

const KM_PER_DEG_LAT = 110.95;

/** Fit `bbox` inside a width x height box (uniform scale, centred, `padding` px on each side). */
export function makeProjection(bbox: Bbox, width: number, height: number, padding = 0): Projection {
  const midLat = (bbox.south + bbox.north) / 2;
  const k = Math.cos((midLat * Math.PI) / 180);
  const spanX = (bbox.east - bbox.west) * k;
  const spanY = bbox.north - bbox.south;
  const scale = Math.min((width - 2 * padding) / spanX, (height - 2 * padding) / spanY);
  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;

  const project = ([lon, lat]: LonLat): [number, number] => [
    offsetX + (lon - bbox.west) * k * scale,
    offsetY + (bbox.north - lat) * scale,
  ];
  const unproject = (x: number, y: number): LonLat => [
    bbox.west + (x - offsetX) / (k * scale),
    bbox.north - (y - offsetY) / scale,
  ];
  const path = (rings: readonly (readonly (readonly number[])[])[]) =>
    rings
      .map(
        (ring) =>
          ring
            .map((p, i) => {
              const [x, y] = project([p[0], p[1]]);
              return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
            })
            .join("") + "Z",
      )
      .join("");

  return { width, height, bbox, project, unproject, path, pxPerKm: scale / KM_PER_DEG_LAT };
}

/** A bbox `km` kilometres around a point (for zooming to a field or an address). */
export function bboxAround(lat: number, lon: number, km: number): Bbox {
  const dLat = km / KM_PER_DEG_LAT;
  const dLon = km / (KM_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180));
  return { west: lon - dLon, south: lat - dLat, east: lon + dLon, north: lat + dLat };
}

const SQ_M_PER_ACRE = 4046.86;

/**
 * An APPROXIMATE field outline: a rectangle of the right area centred on the field's point.
 * The data files carry a point and an acreage but no boundary yet, so anything drawn with this
 * must be labelled "Approximate outline". Deterministic for a given field.
 */
export function approximateOutline(lat: number, lon: number, acres: number): LonLat[][] {
  const area = Math.max(acres, 1) * SQ_M_PER_ACRE;
  const aspect = 1.5;
  const h = Math.sqrt(area / aspect);
  const w = h * aspect;
  // A small fixed tilt per field so outlines do not all look identical.
  const seed = Math.abs(Math.sin(lat * 127.1 + lon * 311.7));
  const angle = (seed - 0.5) * 0.9;
  const mPerDegLat = KM_PER_DEG_LAT * 1000;
  const mPerDegLon = mPerDegLat * Math.cos((lat * Math.PI) / 180);
  const corners: [number, number][] = [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
    [-w / 2, -h / 2],
  ];
  return [
    corners.map(([x, y]) => {
      const rx = x * Math.cos(angle) - y * Math.sin(angle);
      const ry = x * Math.sin(angle) + y * Math.cos(angle);
      return [lon + rx / mPerDegLon, lat + ry / mPerDegLat] as LonLat;
    }),
  ];
}
