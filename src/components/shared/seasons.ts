// Lays a rotation (a list of crop names) onto a calendar, for the season bars.
// Pure, no I/O. Months are fractional and 0-based: 0 = 1 January, 4.5 = mid May, 12 = January of
// the second year.
//
// The windows below are TYPICAL planting and harvest times, not measurements for one field.
// Every caption that shows season bars must say so ("Typical planting and harvest windows").
// The Piedmont and Choluteca tables are rounded, hand-set values (North Carolina Piedmont, and
// Choluteca's primera rains that start in May); the Piedmont ones agree with the North Carolina row
// of the handbook below to within about half a month. The other US regions are rounded from the
// state rows of USDA NASS "Field Crops Usual Planting and Harvesting Dates" (Agricultural
// Handbook 628, October 2010, https://esmis.nal.usda.gov/publication/usual-planting-and-harvesting-dates-us-field-crops;
// the old nass.usda.gov/Publications/Todays_Reports/reports/fcdate10.pdf link returns 404):
// plantFrom is the start of the "most active" planting range, plantBy the "End" planting date,
// and length runs from plantFrom to about the start of harvest, so each window is an average of a
// few states and is only "typical" for a field inside the region's box. Dates a grower should rely
// on come from local extension. Central America and the tropics reuse the Choluteca calendar, moved
// to the local rainy season by `shiftMonths`; FAO GIEWS country briefs for Honduras, Guatemala,
// El Salvador and Nicaragua (https://www.fao.org/giews/countrybrief/country.jsp?code=HND, GTM, SLV,
// NIC) report primera maize harvested around August-October and postrera maize planted from
// September, which the windows follow, but they carry no month-by-month calendar.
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

import { cropKind, cropLabel, type CropKind } from "./crops";
import type { Locale } from "../../lib/i18n/locales";
import { translate, translateDynamic } from "../../lib/i18n/translate";
import type { Region } from "../../lib/regions";

export type { Region } from "../../lib/regions";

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
  // Added for live fields. NASS Handbook 628, North Carolina row: cotton most active planting from May 1,
  // End Jun 1, harvest from Sep 30 to Oct 10.
  cotton: { plantFrom: 4, plantBy: 5, length: 5 }, // May -> Oct
};

const CHOLUTECA: Record<string, Window> = {
  corn: { plantFrom: 4, plantBy: 5.5, length: 7 }, // maize, primera then postrera: May -> end Nov
  sorghum: { plantFrom: 4.5, plantBy: 6, length: 7 }, // maicillo: mid May -> mid Dec
  cover: { plantFrom: 8, plantBy: 11.5, length: 6 }, // velvet bean after maize, into the dry season: -> end Feb
  // Added for the Dry Corridor and the tropics. FAO GIEWS country briefs
  // (https://www.fao.org/giews/countrybrief/country.jsp?code=HND, and code=GTM, SLV, NIC) report
  // primera maize harvested around August-October and postrera maize planted from September, which
  // these windows follow. The briefs carry no month-by-month calendar, so the dates are hand-set.
  "maize (primera)": { plantFrom: 4, plantBy: 5.5, length: 4.5 }, // primera only: May -> mid Sep
  beans: { plantFrom: 8, plantBy: 9, length: 3 }, // frijol, postrera: Sep -> end Nov (crop_facts window 09-01 to 12-20)
};

// US regions other than the Piedmont: rounded from the NASS Handbook 628 state rows (see the header).
// Averages over: southeast = GA, AL, SC; cornbelt = IA, IL, IN, OH; plains = KS, NE, OK;
// delta = AR, MS, LA; california = CA. The double-crop soybean and the cover-crop windows are not in
// the handbook: they are hand-set from the cover-crop guides (SARE) and extension planting dates.
const SOUTHEAST: Record<string, Window> = {
  corn: { plantFrom: 2.5, plantBy: 4.5, length: 4.5 }, // mid Mar -> mid Aug
  "corn silage": { plantFrom: 2.5, plantBy: 4.5, length: 3.5 }, // mid Mar -> end Jun
  soybean: { plantFrom: 4.5, plantBy: 6, length: 5 }, // mid May -> mid Oct
  dcsoy: { plantFrom: 5.5, plantBy: 6.5, length: 5 }, // after wheat: mid Jun -> mid Nov
  wheat: { plantFrom: 10, plantBy: 11.5, length: 6.5 }, // Nov -> mid May
  sorghum: { plantFrom: 4, plantBy: 6.5, length: 4 }, // May -> end Aug
  cotton: { plantFrom: 4, plantBy: 5, length: 5 }, // May -> Oct
  cover: { plantFrom: 9.5, plantBy: 11.5, length: 6 }, // cereal rye / clover: mid Oct -> mid Apr
};

const MIDWEST: Record<string, Window> = {
  corn: { plantFrom: 4, plantBy: 5, length: 5 }, // May -> Oct
  "corn silage": { plantFrom: 4, plantBy: 5, length: 4 }, // May -> Sep
  soybean: { plantFrom: 4, plantBy: 5.5, length: 4.5 }, // May -> mid Sep
  dcsoy: { plantFrom: 6, plantBy: 6.5, length: 4 }, // after wheat: Jul -> Nov
  wheat: { plantFrom: 9, plantBy: 10, length: 9 }, // winter wheat: Oct -> Jul
  sorghum: { plantFrom: 4.5, plantBy: 6, length: 4.5 }, // mid May -> end Sep
  cotton: { plantFrom: 4.5, plantBy: 6, length: 5 }, // Kansas row only: mid May -> mid Oct
  cover: { plantFrom: 9, plantBy: 10.5, length: 7 }, // cereal rye after harvest: Oct -> May
  // Michigan trial in SARE's red clover guide: drilled in August after wheat, killed by mid May.
  // https://www.sare.org/publications/managing-cover-crops-profitably/legume-cover-crops/red-clover/
  "red clover": { plantFrom: 7, plantBy: 8.5, length: 9.5 },
};

const CORNBELT: Record<string, Window> = { ...MIDWEST };
/** A generic mid-latitude calendar: the Corn Belt and Plains averages (northern hemisphere, shifted by the caller). */
const TEMPERATE: Record<string, Window> = { ...MIDWEST };

const PLAINS: Record<string, Window> = {
  corn: { plantFrom: 3.5, plantBy: 4.5, length: 5 }, // mid Apr -> mid Sep
  soybean: { plantFrom: 4, plantBy: 6, length: 4.5 }, // May -> mid Sep
  dcsoy: { plantFrom: 6, plantBy: 6.5, length: 4 }, // after wheat: Jul -> Nov
  wheat: { plantFrom: 8.5, plantBy: 10, length: 9 }, // winter wheat: mid Sep -> mid Jun
  sorghum: { plantFrom: 4.5, plantBy: 6, length: 4.5 }, // mid May -> end Sep
  cotton: { plantFrom: 4.5, plantBy: 5.5, length: 5 }, // mid May -> mid Oct
  cover: { plantFrom: 8, plantBy: 10, length: 7.5 }, // hairy vetch / rye: Sep -> mid Apr
};

const DELTA: Record<string, Window> = {
  corn: { plantFrom: 3, plantBy: 4, length: 4.5 }, // Apr -> mid Aug
  soybean: { plantFrom: 4, plantBy: 5.5, length: 4.5 }, // May -> mid Sep
  dcsoy: { plantFrom: 5.5, plantBy: 6.5, length: 5 }, // after wheat: mid Jun -> mid Nov
  wheat: { plantFrom: 9.5, plantBy: 11, length: 7.5 }, // mid Oct -> end May
  sorghum: { plantFrom: 3.5, plantBy: 5, length: 4 }, // mid Apr -> mid Aug
  cotton: { plantFrom: 4, plantBy: 5, length: 5 }, // May -> Oct
  rice: { plantFrom: 3.5, plantBy: 5, length: 4.5 }, // mid Apr -> end Aug
  cover: { plantFrom: 9.5, plantBy: 11.5, length: 6 }, // cereal rye: mid Oct -> mid Apr
};

// Central Valley, irrigated. Winter wheat forage (cut for silage at boot to soft dough) is planted
// Oct-Dec and cut in Mar-Apr before a corn silage crop goes in: UC Cooperative Extension practice,
// hand-set (it is not in the handbook). Sorghum has no California row in the handbook: Plains values.
const CALIFORNIA: Record<string, Window> = {
  corn: { plantFrom: 3, plantBy: 6.5, length: 5.5 }, // Apr -> mid Sep
  "corn silage": { plantFrom: 3.5, plantBy: 6.5, length: 4.5 }, // after a winter forage: mid Apr -> mid Sep
  soybean: { plantFrom: 4.5, plantBy: 6, length: 4.5 }, // no row in the handbook: Plains values
  wheat: { plantFrom: 9.5, plantBy: 12, length: 7 }, // Oct -> mid May (handbook End date Feb 1, held to year end)
  "winter wheat forage": { plantFrom: 9.5, plantBy: 11.5, length: 5.5 }, // mid Oct -> end Mar
  sorghum: { plantFrom: 4.5, plantBy: 6, length: 4.5 }, // mid May -> end Sep
  cotton: { plantFrom: 3.5, plantBy: 4.5, length: 6 }, // mid Apr -> mid Oct
  rice: { plantFrom: 4, plantBy: 5.5, length: 4.5 }, // May -> mid Sep
  cover: { plantFrom: 9.5, plantBy: 11.5, length: 5.5 }, // winter cover: mid Oct -> end Mar
};

// China. Rounded, hand-set windows (months 0-based: 9 = 1 October). Sources: USDA FAS IPAD crop calendars and
// production maps for China (https://ipad.fas.usda.gov/rssiws/al/che_cropprod.aspx) and the ChinaCropPhen1km phenology maps
// (Luo et al. 2020, https://doi.org/10.5194/essd-12-197-2020). North China Plain: winter wheat sown early to mid
// October and cut in early June, summer maize (or soybean) sown straight after it in June and harvested late
// September to early October. Northeast China: one crop, sown late April to May, harvested September to October.
// Loess Plateau: dryland winter wheat sown in September and cut in late June, then a summer fallow; spring maize
// under plastic film from late April. Lower Yangtze: rice transplanted in June after the winter wheat and
// harvested late October, wheat sown in November and cut in late May.
const NORTH_CHINA_PLAIN: Record<string, Window> = {
  wheat: { plantFrom: 9.1, plantBy: 9.7, length: 8 }, // early Oct -> early Jun
  corn: { plantFrom: 5.2, plantBy: 5.8, length: 3.7 }, // summer maize: early Jun -> end Sep
  soybean: { plantFrom: 5.2, plantBy: 5.8, length: 3.5 }, // summer soybean after wheat
  dcsoy: { plantFrom: 5.2, plantBy: 5.8, length: 3.5 },
  cotton: { plantFrom: 3.6, plantBy: 4.3, length: 5.5 }, // spring cotton: late Apr -> Oct
  sorghum: { plantFrom: 5.2, plantBy: 5.8, length: 3.7 },
  cover: { plantFrom: 9.1, plantBy: 10, length: 6 },
};

const NORTHEAST_CHINA: Record<string, Window> = {
  corn: { plantFrom: 3.8, plantBy: 4.6, length: 5 }, // late Apr -> late Sep
  soybean: { plantFrom: 4, plantBy: 4.8, length: 4.6 }, // May -> late Sep
  rice: { plantFrom: 4.4, plantBy: 5, length: 4.5 }, // transplanted mid May -> end Sep
  sorghum: { plantFrom: 4, plantBy: 4.8, length: 4.5 },
  cover: { plantFrom: 8.5, plantBy: 9.5, length: 8 },
};

const LOESS_PLATEAU: Record<string, Window> = {
  wheat: { plantFrom: 8.2, plantBy: 9, length: 9.5 }, // dryland winter wheat: early Sep -> late Jun
  corn: { plantFrom: 3.6, plantBy: 4.3, length: 5 }, // spring maize under film: late Apr -> late Sep
  soybean: { plantFrom: 4, plantBy: 5, length: 4.5 },
  sorghum: { plantFrom: 4, plantBy: 5, length: 4.5 },
  cover: { plantFrom: 8.5, plantBy: 9.5, length: 7 },
};

const YANGTZE: Record<string, Window> = {
  rice: { plantFrom: 5.1, plantBy: 5.7, length: 4.6 }, // transplanted early Jun -> late Oct
  wheat: { plantFrom: 10, plantBy: 10.8, length: 6.8 }, // Nov -> late May
  corn: { plantFrom: 5.1, plantBy: 5.7, length: 3.7 }, // summer maize after wheat
  soybean: { plantFrom: 5.1, plantBy: 5.8, length: 4 },
  dcsoy: { plantFrom: 5.1, plantBy: 5.8, length: 4 },
  cover: { plantFrom: 9.8, plantBy: 10.8, length: 6 }, // a winter green manure after rice -> Apr
};

/**
 * Hay or pasture is seeded in late summer to autumn (Sep to mid Nov), then held. The same in every
 * region: alfalfa is seeded in spring in the north, so treat this as typical, not exact.
 */
const HAY_SEEDING = { plantFrom: 8, plantBy: 10.5 } as const;
/** A perennial stand is held until the next crop goes in, if that is within this many months. */
const HAY_HOLD_MAX_GAP = 6;

const EPS = 1e-6;

/** A sequence entry that stands for a whole fallow year (see parseItems). */
const FALLOW_YEAR_RE = /^fallow year$/i;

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

type Item = { idx: number; name: string; kind: CropKind; years: number; fallow?: boolean };
type Placed = { idx: number; name: string; kind: CropKind; start: number; end: number; perennial: boolean };

const TABLES: Record<Region, Record<string, Window>> = {
  piedmont: PIEDMONT,
  choluteca: CHOLUTECA,
  southeast: SOUTHEAST,
  cornbelt: CORNBELT,
  plains: PLAINS,
  delta: DELTA,
  california: CALIFORNIA,
  "dry-corridor": CHOLUTECA,
  "north-china-plain": NORTH_CHINA_PLAIN,
  "northeast-china": NORTHEAST_CHINA,
  "loess-plateau": LOESS_PLATEAU,
  yangtze: YANGTZE,
  temperate: TEMPERATE,
  tropical: CHOLUTECA,
};

/** A window moved `shift` months later in the year (a whole number, any sign). The window keeps its width. */
function shiftWindow<W extends { plantFrom: number; plantBy: number }>(w: W, shift: number): W {
  const s = ((Math.round(shift) % 12) + 12) % 12;
  if (s === 0) return w;
  const plantFrom = (w.plantFrom + s) % 12;
  return { ...w, plantFrom, plantBy: plantFrom + (w.plantBy - w.plantFrom) };
}

function windowFor(name: string, kind: CropKind, region: Region, shift: number): Window | null {
  const table = TABLES[region];
  const w = kind === "dcsoy" ? (table.dcsoy ?? null) : (table[name.trim().toLowerCase()] ?? table[kind] ?? null);
  return w ? shiftWindow(w, shift) : null;
}

/** Sequence entries -> placeable items. Merges runs of "hay" (a three-year stand is one item). */
function parseItems(
  sequence: readonly string[],
  region: Region,
  shift: number,
): { items: Item[]; unknown: string[] } {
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
    if (kind === "bare") {
      // "fallow year" (and only that exact name) is a real gap: the next crop waits for its window in the
      // following year (wheat -> fallow -> sorghum). Plain "fallow" / "bare soil" entries are still ignored.
      if (FALLOW_YEAR_RE.test(name.trim())) items.push({ idx, name, kind: "bare", years: 1, fallow: true });
      return;
    }
    const afterWheat = n > 1 && kinds[(idx - 1 + n) % n] === "wheat";
    const resolved: CropKind = kind === "soybean" && afterWheat ? "dcsoy" : kind;
    if (resolved !== "hay" && !windowFor(name, resolved, region, shift)) {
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
function windowOf(item: Item, region: Region, shift: number): Window | null {
  return item.kind === "hay"
    ? shiftWindow({ ...HAY_SEEDING, length: 0 }, shift)
    : windowFor(item.name, item.kind, region, shift);
}

/**
 * Where a cover crop that starts at `start` has to end so that the crop after it can still go in
 * on time: its first planting window still open at or after `start`. Null when the cover can run
 * to its usual end. Only a crop that needs the ground (not another cover crop) holds the cover back.
 */
function coverEndFor(start: number, usualEnd: number, next: Window | null): number | null {
  if (!next) return null;
  let year = Math.floor(start / 12) - 1; // the year before too: a shifted window can run past 31 December
  while (year * 12 + next.plantBy < start) year++;
  if (usualEnd <= year * 12 + next.plantBy + EPS) return null;
  // The crop after it would have to wait a whole extra year: end the cover as its window opens.
  return Math.max(start + 0.5, year * 12 + next.plantFrom);
}

/** Place the items one after the other, starting with item `offset`. Absolute (unwrapped) months. */
function place(
  items: readonly Item[],
  offset: number,
  region: Region,
  shift: number,
): { placed: Placed[]; end: number } {
  const n = items.length;
  const placed: Placed[] = [];
  let cursor = 0;
  for (let i = 0; i < n; i++) {
    const item = items[(offset + i) % n];
    if (item.fallow) {
      // Skip the rest of this year: the next crop goes in at its window in the following year.
      cursor = Math.max(cursor, Math.ceil((cursor - EPS) / 12) * 12);
      continue;
    }
    const perennial = item.kind === "hay";
    const w = windowOf(item, region, shift);
    if (!w) continue;
    // First planting window that is still open at or after the cursor (the year before too: a
    // shifted window can run past 31 December).
    let year = Math.floor(cursor / 12) - 1;
    while (year * 12 + w.plantBy < cursor) year++;
    const start = Math.max(cursor, year * 12 + w.plantFrom);
    // Hay: seeded in autumn, then `years` full calendar years of cuttings.
    let end = perennial ? (Math.floor(start / 12) + 1 + item.years) * 12 : year * 12 + w.plantFrom + w.length;
    if (item.kind === "cover" && n > 1) {
      const next = items[(offset + i + 1) % n];
      const clipped = coverEndFor(start, end, next.kind === "cover" ? null : windowOf(next, region, shift));
      if (clipped !== null) end = clipped;
    }
    placed.push({ idx: item.idx, name: item.name, kind: item.kind, start, end, perennial });
    cursor = end;
  }
  return { placed, end: cursor };
}

/** The loop closes when the first crop can be planted again in its own window. */
function cycleOf(placed: readonly Placed[], end: number): number {
  const first = placed[0];
  const last = placed[placed.length - 1];
  return Math.max(12, Math.ceil((Math.max(last.end, end) - first.start - 1e-9) / 12) * 12);
}

/** A crop's stretch of the calendar. `yearRound` marks the stand that fills every month (its +/-1000 ends are not dates). */
type Span = Placed & { yearRound?: boolean };

/** Cover [from, to) with the spans (sorted by start), filling the gaps with bare soil. */
function tile(spans: readonly Span[], from: number, to: number, locale: Locale = "en"): SeasonSegment[] {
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
      label: translate(locale, "shared.crop.bareSoil"),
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
      label: cropLabel(s.kind === "dcsoy" ? "double-crop soybean" : s.name, locale),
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
export function layoutSeasons(
  sequence: readonly string[],
  region: Region = "piedmont",
  months = 24,
  shiftMonths = 0,
  locale: Locale = "en",
): SeasonLayout {
  const bar = Math.max(1, months);
  const calShift = Number.isFinite(shiftMonths) ? shiftMonths : 0;
  const { items, unknown } = parseItems(sequence, region, calShift);

  if (items.every((it) => it.fallow)) {
    return {
      cycleMonths: 12,
      segments: tile([], 0, bar, locale),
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
    restartsWith = cropLabel(items[0].name, locale);
  } else {
    // Try each starting crop; keep the one that makes the shortest full turn (real rotations are loops).
    let best: { placed: Placed[]; cycle: number } | null = null;
    for (let offset = 0; offset < items.length; offset++) {
      const { placed, end } = place(items, offset, region, calShift);
      const c = cycleOf(placed, end);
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
    restartsWith = cropLabel(restartsWith, locale);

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

  const segments = tile(spans, 0, bar, locale);
  const continues = cycle > bar + EPS ? tile(spans, bar, cycle, locale) : [];

  // Bare months per year, measured over one full turn of the loop.
  const bareMonths = tile(spans, 0, cycle, locale)
    .filter((s) => s.kind === "bare")
    .reduce((sum, s) => sum + (s.end - s.start), 0);
  const bareMonthsPerYear = Math.round((bareMonths / (cycle / 12)) * 10) / 10;

  return { cycleMonths: cycle, segments, bareMonthsPerYear, unknown, months: bar, continues, restartsWith };
}

/** The shift (whole months) a live field's calendar is moved by: `_meta.seasonShiftMonths`, 0 unless it is a finite number. */
export function seasonShiftOfField(field: { _meta?: { seasonShiftMonths?: unknown } }): number {
  const v = field._meta?.seasonShiftMonths;
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

/** One crop's typical planting window in a region, in the layout's fractional months (0 = 1 January). */
export type RegionWindow = { crop: string; plantFrom: number; plantBy: number; length: number };

/**
 * The planting windows of a region's table, moved by `shiftMonths`, for the planting calendar. Crops
 * are named as in the table ("corn", "winter wheat forage", "cover", ...); `cover` is any cover crop.
 */
export function regionWindows(region: Region, shiftMonths = 0): RegionWindow[] {
  const shift = Number.isFinite(shiftMonths) ? shiftMonths : 0;
  return Object.entries(TABLES[region]).map(([crop, w]) => {
    const moved = shiftWindow(w, shift);
    return { crop, plantFrom: moved.plantFrom, plantBy: moved.plantBy, length: moved.length };
  });
}

export const MONTH_INITIALS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"] as const;
export const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const MONTH_LONG_EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

type MonthNames = { short: readonly string[]; long: readonly string[]; initials: readonly string[] };
const MONTH_NAMES: Partial<Record<Locale, MonthNames>> = {};

function monthNames(locale: Locale): MonthNames {
  const cached = MONTH_NAMES[locale];
  if (cached) return cached;
  const made: MonthNames =
    locale === "en"
      ? { short: MONTH_SHORT, long: MONTH_LONG_EN, initials: MONTH_INITIALS }
      : (() => {
          const short = MONTH_SHORT.map((fallback, m) => translateDynamic(locale, `shared.month.short.${m + 1}`, fallback));
          const long = MONTH_LONG_EN.map((fallback, m) => translateDynamic(locale, `shared.month.long.${m + 1}`, fallback));
          return { short, long, initials: short.map((name) => name.charAt(0).toUpperCase()) };
        })();
  MONTH_NAMES[locale] = made;
  return made;
}

/** The twelve short month names, January first: "Jan" (English) or "Ene" (Spanish). */
export function monthShort(locale: Locale = "en"): readonly string[] {
  return monthNames(locale).short;
}

/** The twelve full month names, January first: "January" (English) or "enero" (Spanish, lower case as in a sentence). */
export function monthLong(locale: Locale = "en"): readonly string[] {
  return monthNames(locale).long;
}

/** The twelve month initials, January first: "J F M ..." or "E F M ...". */
export function monthInitials(locale: Locale = "en"): readonly string[] {
  return monthNames(locale).initials;
}

/** A month (0 to 11, any whole number: it wraps) as written inside a phrase: "Apr" in English, "abril" in Spanish. */
export function monthWord(m: number, locale: Locale = "en"): string {
  const i = ((m % 12) + 12) % 12;
  return locale === "en" ? MONTH_SHORT[i] : monthNames(locale).long[i];
}

/** 4.5 -> "mid May", 10 -> "Nov", 17.5 -> "mid Jun". */
export function monthName(t: number, locale: Locale = "en"): string {
  const m = ((Math.floor(t) % 12) + 12) % 12;
  const name = monthWord(m, locale);
  return t - Math.floor(t) >= 0.4 ? translate(locale, "shared.season.mid", { month: name }) : name;
}

/**
 * A position on the bar in plain words. As the start of something: 10 -> "early Nov". As the
 * end of something: 16 -> "end of Apr", 8.5 -> "mid Sep". Always names the month, never the year.
 */
export function monthPhrase(t: number, edge: "start" | "end" = "start", locale: Locale = "en"): string {
  const whole = Math.floor(t + EPS);
  const frac = t - whole;
  if (frac < 0.25) {
    return edge === "end"
      ? translate(locale, "shared.season.endOf", { month: monthWord(whole - 1, locale) })
      : translate(locale, "shared.season.early", { month: monthWord(whole, locale) });
  }
  if (frac < 0.75) return translate(locale, "shared.season.mid", { month: monthWord(whole, locale) });
  return edge === "end"
    ? translate(locale, "shared.season.endOf", { month: monthWord(whole, locale) })
    : translate(locale, "shared.season.late", { month: monthWord(whole, locale) });
}

/** Which year of the bar a position falls in (1-based). An end that lands on a year line belongs to the year before. */
export function yearOf(t: number, edge: "start" | "end" = "start"): number {
  return Math.floor((edge === "end" ? t - EPS : t + EPS) / 12) + 1;
}

/** "mid Apr to mid Sep of year 1", or "mid Sep of year 1 to mid May of year 2". */
export function describeRange(start: number, end: number, locale: Locale = "en"): string {
  const ys = yearOf(start);
  const ye = yearOf(end, "end");
  const a = monthPhrase(start, "start", locale);
  const b = monthPhrase(end, "end", locale);
  return ys === ye
    ? translate(locale, "shared.season.rangeSameYear", { from: a, to: b, year: ys })
    : translate(locale, "shared.season.rangeAcross", { from: a, to: b, fromYear: ys, toYear: ye });
}

/** 5 -> "5 months", 1 -> "1 month", 5.5 -> "5.5 months", 42 -> "3.5 years". */
export function formatDuration(months: number, locale: Locale = "en"): string {
  if (months >= 24) {
    const years = Math.round((months / 12) * 10) / 10;
    return translate(locale, "shared.duration.years", { count: years });
  }
  const m = Math.round(months * 10) / 10;
  return m === 1 ? translate(locale, "shared.duration.month") : translate(locale, "shared.duration.months", { count: m });
}

const SHORT_LABELS: Record<string, string> = {
  soybean: "Soy",
  "crimson clover": "Clover",
  "cereal rye": "Rye",
  "grain sorghum": "Sorghum",
  "corn silage": "Silage",
};

/** Label candidates for a segment, longest first, for fitting into a narrow segment. */
export function labelOptions(seg: Pick<SeasonSegment, "name" | "kind" | "label">, locale: Locale = "en"): string[] {
  if (seg.kind === "bare") return [translate(locale, "shared.crop.bareSoil"), translate(locale, "shared.crop.bare")];
  if (seg.kind === "dcsoy") {
    return [translate(locale, "shared.label.dcsoy.long"), translate(locale, "shared.label.dcsoy.mid"), translate(locale, "shared.label.dcsoy.short")];
  }
  const key = seg.name.trim().toLowerCase();
  const english = SHORT_LABELS[key];
  const short = english === undefined ? undefined : locale === "en" ? english : translateDynamic(locale, `shared.cropShort.${key}`, english);
  const out = [seg.label];
  if (short && short !== seg.label) out.push(short);
  return out;
}
