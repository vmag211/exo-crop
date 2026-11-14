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
