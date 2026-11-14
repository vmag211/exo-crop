// Lays a rotation (a list of crop names) onto a calendar, for the season bars.
// Pure, no I/O. Months are fractional and 0-based: 0 = 1 January, 4.5 = mid May, 12 = January of
// the second year.
//
// The windows below are TYPICAL planting and harvest times, not measurements for one field.
// Every caption that shows season bars must say so ("Typical planting and harvest windows").
// Charlotte-area windows follow the North Carolina Piedmont planting calendars published by
// NC State Extension (https://content.ces.ncsu.edu/); Choluteca windows follow the primera
// (May) rains.

import { cropKind, cropLabel, type CropKind } from "@/components/shared/crops";

export type Region = "piedmont" | "choluteca";

type Window = {
  /** Earliest usual planting time, month of year (0-12). */
  plantFrom: number;
  /** Latest usual planting time, month of year. */
  plantBy: number;
  /** Months from `plantFrom` to harvest or termination, when planted on time. */
  length: number;
};

const PIEDMONT: Record<string, Window> = {
  corn: { plantFrom: 3.5, plantBy: 5, length: 5 }, // mid Apr -> mid Sep
  "corn silage": { plantFrom: 3.5, plantBy: 5, length: 4 }, // mid Apr -> mid Aug
  soybean: { plantFrom: 4.5, plantBy: 6, length: 5 }, // mid May -> mid Oct
  dcsoy: { plantFrom: 5.5, plantBy: 6.5, length: 5 }, // mid Jun (after wheat) -> mid Nov
  wheat: { plantFrom: 10, plantBy: 11.5, length: 7.5 }, // Nov -> mid Jun
  sorghum: { plantFrom: 4.5, plantBy: 6, length: 5 }, // mid May -> mid Oct
  cover: { plantFrom: 9, plantBy: 11.5, length: 6.5 }, // Oct -> mid Apr
  triticale: { plantFrom: 9, plantBy: 11, length: 7 }, // Oct -> early May (forage cut)
};

const CHOLUTECA: Record<string, Window> = {
  corn: { plantFrom: 4.5, plantBy: 5.5, length: 4 }, // primera maize: mid May -> mid Sep
  sorghum: { plantFrom: 4.5, plantBy: 6, length: 7 }, // maicillo: mid May -> mid Dec
  cover: { plantFrom: 8, plantBy: 10, length: 6 }, // velvet bean after maize, through the dry season
};

export type SeasonSegment = {
  /** Crop name as written in the data, or "bare soil". */
  name: string;
  label: string;
  kind: CropKind;
  /** Fractional months from the start of the bar. */
  start: number;
  end: number;
};

export type SeasonLayout = {
  /** Length of one full turn of the rotation, in months (a multiple of 12). */
  cycleMonths: number;
  /** Segments covering 0..months with no gaps or overlaps, bare soil included. */
  segments: SeasonSegment[];
  /** Months of bare soil in one average year of the rotation. */
  bareMonthsPerYear: number;
  /** Crop names that could not be placed (no known window). */
  unknown: string[];
};

type Placed = { name: string; kind: CropKind; start: number; end: number };

function windowFor(name: string, kind: CropKind, afterWheat: boolean, region: Region): Window | null {
  const table = region === "choluteca" ? CHOLUTECA : PIEDMONT;
  if (kind === "soybean" && afterWheat) return table.dcsoy ?? null;
  return table[name] ?? table[kind] ?? null;
}

/** Place the sequence starting at index `offset`; returns absolute (unwrapped) spans. */
function place(sequence: readonly string[], offset: number, region: Region): { placed: Placed[]; unknown: string[] } {
  const n = sequence.length;
  const placed: Placed[] = [];
  const unknown: string[] = [];
  let cursor = 0;

  for (let i = 0; i < n; i++) {
    const idx = (offset + i) % n;
    const name = sequence[idx];
    const kind = cropKind(name);
    if (!kind || kind === "bare") {
      if (!kind) unknown.push(name);
      continue;
    }
    if (kind === "hay") {
      // Perennial: holds the ground from when it goes in to the end of that calendar year.
      const start = cursor;
      const end = (Math.floor((start + 6) / 12) + 1) * 12;
      placed.push({ name, kind, start, end });
      cursor = end;
      continue;
    }
    const prev = sequence[(idx - 1 + n) % n];
    const afterWheat = n > 1 && cropKind(prev) === "wheat";
    const w = windowFor(name, kind, afterWheat, region);
    if (!w) {
      unknown.push(name);
      continue;
    }
    // First planting window that is still open at or after the cursor.
    let year = Math.floor(cursor / 12);
    while (year * 12 + w.plantBy < cursor) year++;
    const start = Math.max(cursor, year * 12 + w.plantFrom);
    const end = year * 12 + w.plantFrom + w.length;
    placed.push({ name, kind: kind === "soybean" && afterWheat ? "dcsoy" : kind, start, end });
    cursor = end;
  }
  return { placed, unknown };
}

/**
 * Lay out a rotation on a bar `months` long (24 by default: two years).
 * The rotation is treated as a loop, so a winter crop sown at the end shows up again at the start.
 */
export function layoutSeasons(sequence: readonly string[], region: Region = "piedmont", months = 24): SeasonLayout {
  // Try each starting crop; keep the one that makes the shortest full turn (real rotations are loops).
  let best: { placed: Placed[]; unknown: string[]; cycle: number } | null = null;
  for (let offset = 0; offset < Math.max(1, sequence.length); offset++) {
    const { placed, unknown } = place(sequence, offset, region);
    if (placed.length === 0) {
      best ??= { placed, unknown, cycle: 12 };
      continue;
    }
    const first = placed[0].start;
    const lastEnd = placed[placed.length - 1].end;
    // The loop closes when the first crop can be planted again in its own window.
    const cycle = Math.max(12, Math.ceil((lastEnd - first - 1e-9) / 12) * 12);
    if (!best || best.placed.length === 0 || cycle < best.cycle) best = { placed, unknown, cycle };
  }
  const { placed, unknown, cycle } = best ?? { placed: [], unknown: [], cycle: 12 };

  // Unroll the loop across the bar (and one cycle before it, for crops that wrap over New Year).
  const spans: Placed[] = [];
  for (let k = -1; k * cycle < months; k++) {
    for (const p of placed) {
      const start = Math.max(0, p.start + k * cycle);
      const end = Math.min(months, p.end + k * cycle);
      if (end - start > 1e-6) spans.push({ ...p, start, end });
    }
  }
  spans.sort((a, b) => a.start - b.start);

  const segments: SeasonSegment[] = [];
  let t = 0;
  const bare = (start: number, end: number) =>
    segments.push({ name: "bare soil", label: "Bare soil", kind: "bare", start, end });
  for (const s of spans) {
    const start = Math.max(s.start, t);
    if (s.end <= start) continue;
    if (start - t > 1e-6) bare(t, start);
    segments.push({ name: s.name, label: cropLabel(s.kind === "dcsoy" ? "double-crop soybean" : s.name), kind: s.kind, start, end: s.end });
    t = s.end;
  }
  if (months - t > 1e-6) bare(t, months);

  // Bare months per year, measured over one full turn of the loop.
  const covered = placed.reduce((sum, p) => sum + Math.min(p.end - p.start, cycle), 0);
  const bareMonthsPerYear = Math.max(0, Math.round(((cycle - Math.min(covered, cycle)) / (cycle / 12)) * 10) / 10);

  return { cycleMonths: cycle, segments, bareMonthsPerYear, unknown };
}

export const MONTH_INITIALS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"] as const;
export const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** 4.5 -> "mid May", 10 -> "Nov", 17.5 -> "mid Jun". */
export function monthName(t: number): string {
  const m = ((Math.floor(t) % 12) + 12) % 12;
  return t - Math.floor(t) >= 0.4 ? `mid ${MONTH_SHORT[m]}` : MONTH_SHORT[m];
}
