// Lays a rotation (a list of crop names) onto a calendar, for the season bars.
// Pure, no I/O. Months are fractional and 0-based: 0 = 1 January, 4.5 = mid May, 12 = January of
// the second year.
//
// The windows below are TYPICAL planting and harvest times, not measurements for one field.
// Every caption that shows season bars must say so ("Typical planting and harvest windows").
// They are rounded, hand-set values for the North Carolina Piedmont and for Choluteca's primera
// (May) rains. They are not read from a dataset, so no source is cited: have local extension
// confirm them before they are presented as more than "typical".
//
// How a sequence becomes a bar:
//   1. Each entry of the sequence is placed after the one before it, in its own planting window
//      (soybean straight after wheat is double-crop soybean; a run of "hay" entries is one
//      perennial stand that is seeded in autumn and held until the next crop goes in). A cover
//      crop is ended early when keeping it to its usual date would make the crop after it wait a
//      whole extra year (rye before autumn-sown wheat is cut short, not given a year of its own).
//   2. The rotation is a loop, so the turn is closed when the first crop can be planted again.
//      That length (a whole number of years) is `cycleMonths`.
//   3. The loop is unrolled across the bar. Year 1 is the calendar year in which the first listed
//      crop is harvested, so the bar reads in the same order as the rotation's name. A crop that
//      was sown the autumn before (winter wheat) therefore starts at the left edge.
//   4. Gaps become bare soil, so the segments always tile the bar exactly.
// Rotations longer than the bar are cut at the bar's end; `continues` holds the rest of the turn.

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
  soybean: { plantFrom: 4.5, plantBy: 6, length: 5 }, // full season: mid May -> mid Oct
  dcsoy: { plantFrom: 5.5, plantBy: 6.5, length: 5 }, // after wheat: mid Jun -> mid Nov
  wheat: { plantFrom: 10, plantBy: 11.5, length: 7.5 }, // winter wheat: Nov -> mid Jun
  sorghum: { plantFrom: 4.5, plantBy: 6, length: 5 }, // grain sorghum: mid May -> mid Oct
  cover: { plantFrom: 9, plantBy: 11.5, length: 6.5 }, // cover crop: Oct -> mid Apr
  triticale: { plantFrom: 9, plantBy: 11, length: 7 }, // forage: Oct -> early May (cut)
};

const CHOLUTECA: Record<string, Window> = {
  corn: { plantFrom: 4, plantBy: 5.5, length: 7 }, // maize, primera then postrera: May -> end Nov
  sorghum: { plantFrom: 4.5, plantBy: 6, length: 7 }, // maicillo: mid May -> mid Dec
  cover: { plantFrom: 8, plantBy: 11.5, length: 6 }, // velvet bean after maize, into the dry season: -> end Feb
};

/** Hay or pasture is seeded in autumn (Sep to mid Nov), then held. Same in both regions. */
const HAY_SEEDING = { plantFrom: 8, plantBy: 10.5 } as const;
/** A perennial stand is held until the next crop goes in, if that is within this many months. */
const HAY_HOLD_MAX_GAP = 6;

const EPS = 1e-6;

export type SeasonSegment = {
  /** Crop name as written in the data, or "bare soil". */
  name: string;
  label: string;
  kind: CropKind;
  /** Fractional months from the start of the bar. */
  start: number;
  end: number;
  /**
   * Where the crop (or the bare spell) really starts and ends, when the bar's edge cuts it short.
   * For bare soil these are the end of the crop before it and the start of the crop after it.
   * Months from the start of the bar, so `fullStart` can be below 0 (winter wheat sown the
   * autumn before) and `fullEnd` can be past the end of the bar. Left out for a year-round stand
   * and for an all-bare bar with no crop on either side.
   */
  fullStart?: number;
  fullEnd?: number;
  /** A perennial stand that fills every month (hay in every year of the rotation): it has no start or end dates. */
  yearRound?: boolean;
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
  /** Bar length in months that this layout covers. */
  months: number;
  /**
   * What happens after the bar ends, up to the end of one full turn. Empty when the bar already
   * shows a whole turn. Same month numbering as `segments`, so the first one starts at `months`.
   */
  continues: SeasonSegment[];
  /** The crop that begins the next turn (what comes back after the last crop). Empty if none. */
  restartsWith: string;
};

type Item = { idx: number; name: string; kind: CropKind; years: number };
type Placed = { idx: number; name: string; kind: CropKind; start: number; end: number; perennial: boolean };

function windowFor(name: string, kind: CropKind, region: Region): Window | null {
  const table = region === "choluteca" ? CHOLUTECA : PIEDMONT;
  if (kind === "dcsoy") return table.dcsoy ?? null;
  return table[name.trim().toLowerCase()] ?? table[kind] ?? null;
}

/** Sequence entries -> placeable items. Merges runs of "hay" (a three-year stand is one item). */
function parseItems(sequence: readonly string[], region: Region): { items: Item[]; unknown: string[] } {
  const n = sequence.length;
  const kinds = sequence.map((name) => cropKind(name));
  const unknown: string[] = [];
  const items: Item[] = [];

  sequence.forEach((name, idx) => {
    const kind = kinds[idx];
    if (!kind) {
      if (!unknown.includes(name)) unknown.push(name);
      return;
    }
    if (kind === "bare") return;
    const afterWheat = n > 1 && kinds[(idx - 1 + n) % n] === "wheat";
    const resolved: CropKind = kind === "soybean" && afterWheat ? "dcsoy" : kind;
    if (resolved !== "hay" && !windowFor(name, resolved, region)) {
      if (!unknown.includes(name)) unknown.push(name);
      return;
    }
    items.push({ idx, name, kind: resolved, years: 1 });
  });

  const merged: Item[] = [];
  for (const it of items) {
    const prev = merged[merged.length - 1];
    if (it.kind === "hay" && prev?.kind === "hay") prev.years += it.years;
    else merged.push({ ...it });
  }
  // The rotation is a loop: a run of hay at the end joins a run at the start.
  if (merged.length > 1 && merged[0].kind === "hay" && merged[merged.length - 1].kind === "hay") {
    const last = merged.pop() as Item;
    merged[0] = { ...merged[0], idx: last.idx, years: merged[0].years + last.years };
  }
  return { items: merged, unknown };
}

/** The planting window of an item (a perennial stand is seeded in the hay window and held). */
function windowOf(item: Item, region: Region): Window | null {
  return item.kind === "hay" ? { ...HAY_SEEDING, length: 0 } : windowFor(item.name, item.kind, region);
}

/**
 * Where a cover crop that starts at `start` has to end so that the crop after it can still go in
 * on time: its first planting window still open at or after `start`. Null when the cover can run
 * to its usual end. Only a crop that needs the ground (not another cover crop) holds the cover back.
 */
function coverEndFor(start: number, usualEnd: number, next: Window | null): number | null {
  if (!next) return null;
  let year = Math.floor(start / 12);
  while (year * 12 + next.plantBy < start) year++;
  if (usualEnd <= year * 12 + next.plantBy + EPS) return null;
  // The crop after it would have to wait a whole extra year: end the cover as its window opens.
  return Math.max(start + 0.5, year * 12 + next.plantFrom);
}

/** Place the items one after the other, starting with item `offset`. Absolute (unwrapped) months. */
function place(items: readonly Item[], offset: number, region: Region): Placed[] {
  const n = items.length;
  const placed: Placed[] = [];
  let cursor = 0;
  for (let i = 0; i < n; i++) {
    const item = items[(offset + i) % n];
    const perennial = item.kind === "hay";
    const w = windowOf(item, region);
    if (!w) continue;
    // First planting window that is still open at or after the cursor.
    let year = Math.floor(cursor / 12);
    while (year * 12 + w.plantBy < cursor) year++;
    const start = Math.max(cursor, year * 12 + w.plantFrom);
    // Hay: seeded in autumn, then `years` full calendar years of cuttings.
    let end = perennial ? (Math.floor(start / 12) + 1 + item.years) * 12 : year * 12 + w.plantFrom + w.length;
    if (item.kind === "cover" && n > 1) {
      const next = items[(offset + i + 1) % n];
      const clipped = coverEndFor(start, end, next.kind === "cover" ? null : windowOf(next, region));
      if (clipped !== null) end = clipped;
    }
    placed.push({ idx: item.idx, name: item.name, kind: item.kind, start, end, perennial });
    cursor = end;
  }
  return placed;
}

/** The loop closes when the first crop can be planted again in its own window. */
function cycleOf(placed: readonly Placed[]): number {
  const first = placed[0];
  const last = placed[placed.length - 1];
  return Math.max(12, Math.ceil((last.end - first.start - 1e-9) / 12) * 12);
}

/** A crop's stretch of the calendar. `yearRound` marks the stand that fills every month (its +/-1000 ends are not dates). */
type Span = Placed & { yearRound?: boolean };

/** Cover [from, to) with the spans (sorted by start), filling the gaps with bare soil. */
function tile(spans: readonly Span[], from: number, to: number): SeasonSegment[] {
  const out: SeasonSegment[] = [];
  let t = from;
  // A bare spell that the bar's edge cuts really runs from the end of the crop before it to the
  // start of the crop after it. The spans reach well past both edges, so both are found.
  const bare = (start: number, end: number) => {
    let before: number | undefined;
    let after: number | undefined;
    for (const s of spans) {
      if (s.end <= start + EPS && (before === undefined || s.end > before)) before = s.end;
      if (s.start >= end - EPS && (after === undefined || s.start < after)) after = s.start;
    }
    out.push({
      name: "bare soil",
      label: "Bare soil",
      kind: "bare",
      start,
      end,
      ...(before !== undefined ? { fullStart: before } : {}),
      ...(after !== undefined ? { fullEnd: after } : {}),
    });
  };
  for (const s of spans) {
    const start = Math.max(s.start, t);
    const end = Math.min(s.end, to);
    if (end - start <= EPS) continue;
    if (start - t > EPS) bare(t, start);
    out.push({
      name: s.name,
      label: cropLabel(s.kind === "dcsoy" ? "double-crop soybean" : s.name),
      kind: s.kind,
      start,
      end,
      ...(s.yearRound ? { yearRound: true } : { fullStart: s.start, fullEnd: s.end }),
    });
    t = end;
  }
  if (to - t > EPS) bare(t, to);
  return out;
}

/**
 * Lay out a rotation on a bar `months` long (24 by default: two years).
 * The rotation is treated as a loop, so a winter crop sown at the end shows up again at the start.
 */
export function layoutSeasons(sequence: readonly string[], region: Region = "piedmont", months = 24): SeasonLayout {
  const bar = Math.max(1, months);
  const { items, unknown } = parseItems(sequence, region);

  if (items.length === 0) {
    return {
      cycleMonths: 12,
      segments: tile([], 0, bar),
      bareMonthsPerYear: 12,
      unknown,
      months: bar,
      continues: [],
      restartsWith: "",
    };
  }

  let spans: Span[];
  let cycle: number;
  let restartsWith: string;

  if (items.every((it) => it.kind === "hay")) {
    // Hay or pasture every year: one stand that never leaves.
    cycle = 12;
    spans = [{ idx: items[0].idx, name: items[0].name, kind: "hay", start: -1000, end: 1000, perennial: true, yearRound: true }];
    restartsWith = cropLabel(items[0].name);
  } else {
    // Try each starting crop; keep the one that makes the shortest full turn (real rotations are loops).
    let best: { placed: Placed[]; cycle: number } | null = null;
    for (let offset = 0; offset < items.length; offset++) {
      const placed = place(items, offset, region);
      const c = cycleOf(placed);
      if (!best || c < best.cycle) best = { placed, cycle: c };
    }
    const { placed } = best as { placed: Placed[]; cycle: number };
    cycle = (best as { cycle: number }).cycle;

    // Year 1 = the calendar year in which the first listed crop is harvested (a hay stand: its
    // first cutting year), so the bar reads in the order of the rotation's name.
    const firstIdx = Math.min(...items.map((it) => it.idx));
    const anchor = placed.find((p) => p.idx === firstIdx) ?? placed[0];
    const anchorYear = anchor.perennial ? Math.floor(anchor.start / 12) + 1 : Math.floor((anchor.end - EPS) / 12);
    const shift = anchorYear * 12;
    restartsWith = anchor.kind === "dcsoy" ? "double-crop soybean" : anchor.name;
    restartsWith = cropLabel(restartsWith);

    // Unroll the loop across the bar and a good way either side of it.
    const horizon = Math.max(bar, cycle) + 24;
    spans = [];
    for (let k = -6; k <= 6 + Math.ceil(horizon / cycle); k++) {
      for (const p of placed) {
        const start = p.start + k * cycle - shift;
        const end = p.end + k * cycle - shift;
        if (end > -48 && start < horizon + 48) spans.push({ ...p, start, end });
      }
    }
    spans.sort((a, b) => a.start - b.start);

    // A perennial stand holds the ground over winter until the next crop goes in.
    for (let i = 0; i < spans.length - 1; i++) {
      const s = spans[i];
      const gap = spans[i + 1].start - s.end;
      if (s.perennial && gap > EPS && gap <= HAY_HOLD_MAX_GAP) s.end = spans[i + 1].start;
    }
  }

  const segments = tile(spans, 0, bar);
  const continues = cycle > bar + EPS ? tile(spans, bar, cycle) : [];

  // Bare months per year, measured over one full turn of the loop.
  const bareMonths = tile(spans, 0, cycle)
    .filter((s) => s.kind === "bare")
    .reduce((sum, s) => sum + (s.end - s.start), 0);
  const bareMonthsPerYear = Math.round((bareMonths / (cycle / 12)) * 10) / 10;

  return { cycleMonths: cycle, segments, bareMonthsPerYear, unknown, months: bar, continues, restartsWith };
}

export const MONTH_INITIALS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"] as const;
export const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** 4.5 -> "mid May", 10 -> "Nov", 17.5 -> "mid Jun". */
export function monthName(t: number): string {
  const m = ((Math.floor(t) % 12) + 12) % 12;
  return t - Math.floor(t) >= 0.4 ? `mid ${MONTH_SHORT[m]}` : MONTH_SHORT[m];
}

const monthShortAt = (m: number) => MONTH_SHORT[((m % 12) + 12) % 12];

/**
 * A position on the bar in plain words. As the start of something: 10 -> "early Nov". As the
 * end of something: 16 -> "end of Apr", 8.5 -> "mid Sep". Always names the month, never the year.
 */
export function monthPhrase(t: number, edge: "start" | "end" = "start"): string {
  const whole = Math.floor(t + EPS);
  const frac = t - whole;
  if (frac < 0.25) return edge === "end" ? `end of ${monthShortAt(whole - 1)}` : `early ${monthShortAt(whole)}`;
  if (frac < 0.75) return `mid ${monthShortAt(whole)}`;
  return edge === "end" ? `end of ${monthShortAt(whole)}` : `late ${monthShortAt(whole)}`;
}

/** Which year of the bar a position falls in (1-based). An end that lands on a year line belongs to the year before. */
export function yearOf(t: number, edge: "start" | "end" = "start"): number {
  return Math.floor((edge === "end" ? t - EPS : t + EPS) / 12) + 1;
}

/** "mid Apr to mid Sep of year 1", or "mid Sep of year 1 to mid May of year 2". */
export function describeRange(start: number, end: number): string {
  const ys = yearOf(start);
  const ye = yearOf(end, "end");
  const a = monthPhrase(start);
  const b = monthPhrase(end, "end");
  return ys === ye ? `${a} to ${b} of year ${ys}` : `${a} of year ${ys} to ${b} of year ${ye}`;
}

/** 5 -> "5 months", 1 -> "1 month", 5.5 -> "5.5 months", 42 -> "3.5 years". */
export function formatDuration(months: number): string {
  if (months >= 24) {
    const years = Math.round((months / 12) * 10) / 10;
    return `${years} years`;
  }
  const m = Math.round(months * 10) / 10;
  return m === 1 ? "1 month" : `${m} months`;
}

const SHORT_LABELS: Record<string, string> = {
  soybean: "Soy",
  "crimson clover": "Clover",
  "cereal rye": "Rye",
  "grain sorghum": "Sorghum",
  "corn silage": "Silage",
};

/** Label candidates for a segment, longest first, for fitting into a narrow segment. */
export function labelOptions(seg: Pick<SeasonSegment, "name" | "kind" | "label">): string[] {
  if (seg.kind === "bare") return ["Bare soil", "Bare"];
  if (seg.kind === "dcsoy") return ["Double-crop soybean", "Double-crop soy", "Soy"];
  const short = SHORT_LABELS[seg.name.trim().toLowerCase()];
  const out = [seg.label];
  if (short && short !== seg.label) out.push(short);
  return out;
}
