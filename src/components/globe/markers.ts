// Globe markers: the public marker type and the screen-space declutter. Pure, no imports, so it
// runs under plain `node markers.ts` and handles about a thousand points a frame.

export type GlobeMarker = {
  lat: number;
  lon: number;
  label: string;
  /** Field id: a frozen slug or a live id. Opens the field when the card's button is pressed. */
  id?: string;
  /** Overrides the open target, for example "/honduras". */
  href?: string;
  /** Button text for `href`. Defaults to "Open". */
  hrefLabel?: string;
  /** A line of context shown on the card. */
  detail?: string;
  /** Always labelled, drawn larger, and never merged into a cluster. */
  featured?: boolean;
};

export type DeclutterPoint = { x: number; y: number; visible: boolean; featured: boolean };

export type DeclutterResult = {
  /** Indices drawn as single dots (featured ones first). */
  singles: number[];
  /** Groups drawn as one count circle at the members' mean position. */
  clusters: { x: number; y: number; members: number[] }[];
};

/**
 * Greedy declutter in screen space. Featured points are placed first and always stay single.
 * Every other visible point joins the nearest kept point or cluster within `minPx`, or starts
 * its own. A plain point that lands within `minPx` of a featured point is left out: the featured
 * marker already stands for that place, and zooming in separates them. Invisible points
 * (behind the horizon) are ignored. A grid of `minPx` cells keeps it linear in the number of
 * points.
 */
export function declutter(points: DeclutterPoint[], minPx: number): DeclutterResult {
  const n = points.length;
  const cell = Math.max(1, minPx);
  const limit2 = minPx * minPx;
  // Kept entries: a seed position (fixed, so the grid stays valid) and the members it collected.
  const seedX: number[] = [];
  const seedY: number[] = [];
  const members: number[][] = [];
  const isFeatured: boolean[] = [];
  const grid = new Map<number, number[]>();

  const key = (cx: number, cy: number) => (cx + 32768) * 65536 + (cy + 32768);

  function add(i: number, x: number, y: number, featured: boolean): void {
    const k = seedX.length;
    seedX.push(x);
    seedY.push(y);
    members.push([i]);
    isFeatured.push(featured);
    const gk = key(Math.floor(x / cell), Math.floor(y / cell));
    const bucket = grid.get(gk);
    if (bucket) bucket.push(k);
    else grid.set(gk, [k]);
  }

  /** The nearest kept entry within the radius, or -1. */
  function nearest(x: number, y: number): number {
    const cx = Math.floor(x / cell);
    const cy = Math.floor(y / cell);
    let best = -1;
    let bestD = limit2;
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const bucket = grid.get(key(gx, gy));
        if (!bucket) continue;
        for (let b = 0; b < bucket.length; b++) {
          const k = bucket[b];
          const dx = seedX[k] - x;
          const dy = seedY[k] - y;
          const d = dx * dx + dy * dy;
          if (d <= bestD) {
            bestD = d;
            best = k;
          }
        }
      }
    }
    return best;
  }

  for (let i = 0; i < n; i++) {
    const p = points[i];
    if (p.featured && p.visible && Number.isFinite(p.x) && Number.isFinite(p.y)) add(i, p.x, p.y, true);
  }
  for (let i = 0; i < n; i++) {
    const p = points[i];
    if (p.featured || !p.visible || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    const k = nearest(p.x, p.y);
    if (k < 0) add(i, p.x, p.y, false);
    else if (!isFeatured[k]) members[k].push(i);
  }

  const singles: number[] = [];
  const clusters: { x: number; y: number; members: number[] }[] = [];
  for (let k = 0; k < members.length; k++) {
    const m = members[k];
    if (m.length === 1) {
      singles.push(m[0]);
      continue;
    }
    let sx = 0;
    let sy = 0;
    for (let j = 0; j < m.length; j++) {
      sx += points[m[j]].x;
      sy += points[m[j]].y;
    }
    clusters.push({ x: sx / m.length, y: sy / m.length, members: m });
  }
  return { singles, clusters };
}
