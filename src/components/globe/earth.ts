// Loads the bundled NASA Blue Marble texture once and shares it between the globe and the descent.
// Image: public/earth/blue-marble-5400.jpg (5400 x 2700, equirectangular, lon -180..180, lat 90..-90).
// Source: https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/
// Bundled, so no network call leaves the site. Browser only.

export const EARTH_SRC = "/earth/blue-marble-5400.jpg";
export const EARTH_CREDIT = "NASA Blue Marble Next Generation, December 2004 (NASA Earth Observatory)";

let pending: Promise<HTMLImageElement> | null = null;

/** Start loading the Earth texture. Safe to call many times; a failed load can be retried. */
export function preloadEarth(): Promise<HTMLImageElement> {
  if (typeof window === "undefined") return Promise.reject(new Error("No window"));
  if (pending) return pending;
  pending = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      // decode() keeps the main thread free when the texture is first drawn.
      img.decode().then(
        () => resolve(img),
        () => resolve(img),
      );
    };
    img.onerror = () => reject(new Error("Earth texture failed to load"));
    img.src = EARTH_SRC;
  });
  pending.catch(() => {
    pending = null;
  });
  return pending;
}

const scaled = new Map<number, HTMLCanvasElement>();

/**
 * The texture redrawn at a power-of-two size (width x width/2) so WebGL1 can mipmap it and it
 * fits MAX_TEXTURE_SIZE. Cached per width; the 5400 px original is never uploaded as-is.
 */
export function scaledEarth(img: HTMLImageElement, width: number): HTMLCanvasElement {
  const hit = scaled.get(width);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = width / 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D canvas");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  scaled.set(width, canvas);
  return canvas;
}

// ---- land or water under a point ------------------------------------------------------------
// A rough read of the Blue Marble picture itself, used to answer "is this click on farmland?"
// before anything is fetched. Blue Marble draws oceans as dark blue topo-bathymetry and land as
// green, brown or tan, so a pixel is water when blue clearly dominates.
//
//   water: b > 1.25 * r  and  b >= g  and  luminance < 140   (luminance = 0.2126 r + 0.7152 g + 0.0722 b)
//   ice:   lat < -60 (Antarctica)  or  (|lat| > 62 and all of r, g, b > 200)  (Greenland, sea ice)
//   land:  everything else
//
// The brief started from "ice when all channels > 200", but that texture is a December picture
// with snow on the Canadian prairie and the Russian steppe (52 N, 106 W reads rgb 210, 210, 210):
// that is farmland under snow, not ice, so bright pixels only count as ice poleward of 62 degrees.
//
// Checked on 2026-11-14 against the 1024 x 512 resize (sips -Z 1024, read with a Python script):
//   water: Atlantic (30, -40) rgb 10,28,64   Pacific (0, -140) 5,15,42   Gulf of Mexico (25, -90) 10,26,62
//   land:  Kansas (38, -98) 70,65,36   Union County NC (34.98, -80.47) 59,55,28   Choluteca (13.30, -87.19) 55,61,44
//          Sahara (23, 13) 198,156,102   Punjab (30.9, 75.8) 71,78,39   Nile delta (30.8, 31.0) 45,59,22
//          Kenya highlands (-0.5, 36) 57,58,30   Mato Grosso (-13, -56) 51,66,25
//   also: Gulf of Fonseca (13.2, -87.65) water, Greenland (72, -40) ice, Antarctica (-80, 0) ice,
//         Canadian prairie (52, -106) land.
// Known limits: inland lakes read as dark land, and a coastal click can land on a blended pixel
// (one pixel is about 0.35 degrees, 39 km). The analysis service says plainly when it has nothing.

export type Surface = "land" | "water" | "ice";

const SAMPLE_W = 1024;
const SAMPLE_H = 512;
let sample: Uint8ClampedArray | null = null;

/** What the Earth picture shows at (lat, lon). Falls back to "land" if the pixels cannot be read. */
export function landAt(img: HTMLImageElement, lat: number, lon: number): Surface {
  if (lat < -60) return "ice";
  if (!sample) {
    try {
      const ctx = scaledEarth(img, SAMPLE_W).getContext("2d");
      if (!ctx) return "land";
      sample = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
    } catch {
      return "land";
    }
  }
  const lonWrapped = ((((lon + 180) % 360) + 360) % 360) - 180;
  const x = Math.min(SAMPLE_W - 1, Math.max(0, Math.floor(((lonWrapped + 180) / 360) * SAMPLE_W)));
  const y = Math.min(SAMPLE_H - 1, Math.max(0, Math.floor(((90 - lat) / 180) * SAMPLE_H)));
  const o = (y * SAMPLE_W + x) * 4;
  const r = sample[o];
  const g = sample[o + 1];
  const b = sample[o + 2];
  if (Math.abs(lat) > 62 && r > 200 && g > 200 && b > 200) return "ice";
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (b > r * 1.25 && b >= g && luminance < 140) return "water";
  return "land";
}
