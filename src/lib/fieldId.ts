// Field ids. Two kinds share the /field/[id] route:
// - Frozen fields: slugs such as "union-corn", read from data/fields/<id>.json (offline demo).
// - Live fields: any point on Earth, analysed on demand from public NASA and USDA services.
//   Their id encodes the point to 3 decimals (about 100 m): "p-34980-n80470" is 34.980, -80.470.
//   ("n" marks a negative number.) Both kinds match the SAFE_ID pattern in src/lib/data.ts.
// Pure, no I/O, safe on server and client.

const LIVE = /^p-(n?)(\d{1,5})-(n?)(\d{1,6})$/;

/** True for an id made by liveFieldId. */
export function isLiveFieldId(id: string): boolean {
  return LIVE.test(id);
}

const encode = (value: number) => `${value < 0 ? "n" : ""}${Math.round(Math.abs(value) * 1000)}`;

/** The live field id for a point; null when the point is not a valid latitude/longitude. */
export function liveFieldId(lat: number, lon: number): string | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return `p-${encode(lat)}-${encode(lon)}`;
}

/** The point inside a live field id; null for frozen ids or malformed ones. */
export function parseLiveFieldId(id: string): { lat: number; lon: number } | null {
  const m = LIVE.exec(id);
  if (!m) return null;
  const lat = (m[1] ? -1 : 1) * (Number(m[2]) / 1000);
  const lon = (m[3] ? -1 : 1) * (Number(m[4]) / 1000);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}
