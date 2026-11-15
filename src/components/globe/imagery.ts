// Close-up satellite imagery for the descent: NASA GIBS Web Mercator tiles, any point on Earth.
// Pure maths and string building, no imports and no I/O, so it runs on the server, in the browser
// and under plain node.
//
// Layer: Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual (Surface Reflectance, NBAR,
// true colour, global, annual, v3.1, Landsat / WELD). Tile matrix set GoogleMapsCompatible_Level12
// (zoom 0 to 12, 256 px tiles, about 38 m per tile pixel at the equator at zoom 12). The latest
// annual composite is dated 2000-12-01. Cloud-free, which is why it is used instead of MODIS daily.
// Verified 2026-11-14: HTTP 200 with `access-control-allow-origin: *` over Union County NC,
// Choluteca (Honduras) and Kenya.
// API docs: https://nasa-gibs.github.io/gibs-api-docs/

/** Tiles are 256 px squares in the Google Maps / Web Mercator tiling. */
export const TILE_PX = 256;

/** Web Mercator stops at this latitude. */
const MAX_LAT = 85.0511;

export const GIBS_WELD = {
  // Source: https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual/default/2000-12-01/GoogleMapsCompatible_Level12/{z}/{row}/{col}.jpeg
  // (row = XYZ y, col = XYZ x). See https://nasa-gibs.github.io/gibs-api-docs/
  template:
    "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual/default/2000-12-01/GoogleMapsCompatible_Level12/{z}/{row}/{col}.jpeg",
  maxZoom: 12,
  year: 2000,
  credit: "Landsat WELD annual true-colour imagery, 2000, via NASA GIBS / Worldview",
  creditUrl: "https://worldview.earthdata.nasa.gov/",
} as const;

/** The GIBS tile URL for tile column `x` and row `y` at zoom `z` (XYZ scheme, y down from the north). */
export function tileUrl(z: number, x: number, y: number): string {
  return GIBS_WELD.template.replace("{z}", String(z)).replace("{row}", String(y)).replace("{col}", String(x));
}

/**
 * The point's pixel position in the whole-world Web Mercator image at zoom `z` (256 px tiles):
 * x runs east from longitude -180, y runs south from the Mercator top edge. Latitude is clamped
 * to +-85.0511 where the projection ends.
 */
export function worldPx(lat: number, lon: number, z: number): { x: number; y: number } {
  const size = TILE_PX * 2 ** z;
  const clamped = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));
  const phi = (clamped * Math.PI) / 180;
  const x = ((lon + 180) / 360) * size;
  const y = (0.5 - Math.log(Math.tan(Math.PI / 4 + phi / 2)) / (2 * Math.PI)) * size;
  return { x, y };
}

/** Ground metres covered by one tile pixel at latitude `lat` and zoom `z` (Web Mercator shrinks with latitude). */
export function groundMetresPerPx(lat: number, z: number): number {
  return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** z;
}

export type PlateTile = {
  url: string;
  /** Tile top-left minus the point's pixel, in tile pixels (continuous across the antimeridian). */
  dx: number;
  dy: number;
};

/**
 * `cols` x `rows` tiles around the point at zoom `z`, laid out so the point sits as near the middle
 * of the block as whole tiles allow. dx / dy place each tile relative to the point, so a plate whose
 * origin is the point can be moved and scaled with a single transform. Columns wrap around the
 * antimeridian (the URL uses the wrapped column, dx keeps counting); rows past the poles are left out.
 */
export function plateTiles(lat: number, lon: number, z: number, cols: number, rows: number): PlateTile[] {
  const n = 2 ** z;
  const p = worldPx(lat, lon, z);
  const x0 = Math.round(p.x / TILE_PX - cols / 2);
  const y0 = Math.round(p.y / TILE_PX - rows / 2);
  const out: PlateTile[] = [];
  for (let j = 0; j < rows; j++) {
    const ty = y0 + j;
    if (ty < 0 || ty >= n) continue;
    for (let i = 0; i < cols; i++) {
      const tx = x0 + i;
      const wrapped = ((tx % n) + n) % n;
      out.push({ url: tileUrl(z, wrapped, ty), dx: tx * TILE_PX - p.x, dy: ty * TILE_PX - p.y });
    }
  }
  return out;
}
