// Map layers (data/maps/<layer>.json): checking the file, the 5-step colour scale and the number
// formatting shared by the map, the legend and the field chart. Pure: no React, no clock.
//
// Nothing here invents a value. The scale runs from the lowest to the highest value actually in
// the file (all years), so one colour means the same thing in every year.

import type { LoadedMapLayer } from "@/lib/content";
import type { Locale } from "@/lib/i18n/locales";
import { translate } from "@/lib/i18n/translate";
import type { MapLayerId, Source } from "@/lib/types";

/** Names on the layer switcher (docs/fable-build-prompt.md section 5.8): t(`map.layer.${id}`). */
export function layerLabel(locale: Locale, id: MapLayerId): string {
  return translate(locale, `map.layer.${id}`);
}

/** The same names inside a sentence: t(`map.layerIn.${id}`). */
export function layerInWords(locale: Locale, id: MapLayerId): string {
  return translate(locale, `map.layerIn.${id}`);
}

export const STEP_COUNT = 5;

// Each token is written out in full on purpose, so a search for the token name finds every use.
const TOKEN = {
  cream: "var(--color-cream)",
  sky: "var(--color-sky)",
  clay: "var(--color-clay)",
  loam: "var(--color-loam)",
  teal: "var(--color-teal)",
  "teal-deep": "var(--color-teal-deep)",
} as const;

const mix = (a: keyof typeof TOKEN, pct: number, b: keyof typeof TOKEN) => `color-mix(in oklab, ${TOKEN[a]} ${pct}%, ${TOKEN[b]})`;

/**
 * One sequential ramp per layer, light to dark, mixed from the design tokens only. Every ramp
 * starts at the cream of the page and falls steadily in lightness (OKLab L about 0.91 to 0.28 for
 * the teal ramps, 0.43 for sky and clay), so the steps read without relying on hue:
 *   water stress  cream to sky, ending in a sky deepened with teal-deep;
 *   erosion risk  cream to clay, ending in clay deepened with loam;
 *   frost-prone   cream through sage-grey to teal and teal-deep;
 *   bare months   cream to teal-deep through a grey-teal ink, so "nothing growing" reads as quiet.
 * LayerMap, LayerLegend, the layer switcher tiles and the hover card all read these same five
 * colours (through ParsedLayer.steps), so they cannot drift apart.
 */
export const LAYER_RAMP: Record<MapLayerId, readonly string[]> = {
  "water-stress": [mix("sky", 14, "cream"), mix("sky", 40, "cream"), mix("sky", 72, "cream"), mix("teal-deep", 24, "sky"), mix("teal-deep", 62, "sky")],
  erosion: [mix("clay", 9, "cream"), mix("clay", 30, "cream"), mix("clay", 56, "cream"), mix("clay", 86, "cream"), mix("loam", 40, "clay")],
  frost: [mix("teal", 10, "cream"), mix("teal", 30, "cream"), mix("teal", 62, "cream"), TOKEN.teal, TOKEN["teal-deep"]],
  "bare-months": [mix("teal-deep", 7, "cream"), mix("teal-deep", 22, "cream"), mix("teal-deep", 44, "cream"), mix("teal-deep", 70, "cream"), TOKEN["teal-deep"]],
};

export type Cell = {
  /** Position in `ParsedLayer.cells`. */
  index: number;
  lat: number;
  lon: number;
  /** 0 is the northernmost row, 0 the westernmost column. */
  row: number;
  col: number;
  /** One per year; null where the file has no number. */
  values: (number | null)[];
};

export type Step = {
  /** Lowest value in the step (inclusive). */
  lo: number;
  /** Highest value: the next step starts here, or (whole numbers) just after it. */
  hi: number;
  /** The step's extent on a continuous axis (whole-number steps reach half a unit each way). */
  bandLo: number;
  bandHi: number;
  /** "0.40 to 0.52", or "5–6" for whole numbers. */
  label: string;
  color: string;
};

export type ParsedLayer = {
  id: MapLayerId;
  title: string;
  /** Null when the file has no unit. */
  unit: string | null;
  years: number[];
  cells: Cell[];
  rows: number;
  cols: number;
  /** Cell size in degrees. */
  stepLat: number;
  stepLon: number;
  /** Cell size in kilometres, averaged over both directions and rounded. */
  cellKm: number;
  /** Lowest and highest value in the file, all years. */
  min: number;
  max: number;
  decimals: number;
  steps: Step[];
  /** Break points between steps for a continuous layer; null when the steps are whole numbers. */
  edges: number[] | null;
  changesOverTime: boolean;
  /** `_meta.mock` in the file: the values are samples, not measurements. */
  mock: boolean;
  legendLow: string | null;
  legendHigh: string | null;
  /** `sources` from the file, when the pipeline starts writing them. */
  sources: Source[] | null;
  /** Grid entries left out because they had no usable position. */
  skipped: number;
};

export type ParseResult = { ok: true; layer: ParsedLayer } | { ok: false; reason: string };

// One degree of latitude, in kilometres (the usual round figure; enough for "about 10 km").
const KM_PER_DEG = 111;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

const PROVIDERS: readonly string[] = ["NASA", "USDA", "Open-Meteo", "FAO", "CoCoRaHS"];

function isSource(value: unknown): value is Source {
  return (
    isRecord(value) &&
    typeof value.dataset === "string" &&
    typeof value.url === "string" &&
    typeof value.provider === "string" &&
    PROVIDERS.includes(value.provider) &&
    (value.years === undefined || typeof value.years === "string") &&
    (value.resolution === undefined || typeof value.resolution === "string")
  );
}

function round(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

/** Sorted, de-duplicated coordinates (to 4 decimals, so 34.95 and 34.9500001 are one row). */
function uniqueSorted(values: number[]): number[] {
  return [...new Set(values.map((v) => round(v, 4)))].sort((a, b) => a - b);
}

function smallestGap(sorted: number[]): number | null {
  let gap: number | null = null;
  for (let i = 1; i < sorted.length; i++) {
    const d = round(sorted[i] - sorted[i - 1], 4);
    if (d > 0 && (gap === null || d < gap)) gap = d;
  }
  return gap;
}

/** How many decimals the file uses (0, 1 or 2). */
function decimalsOf(values: number[]): number {
  for (let d = 0; d < 2; d++) {
    const f = 10 ** d;
    if (values.every((v) => Math.abs(v * f - Math.round(v * f)) < 1e-6)) return d;
  }
  return 2;
}

function buildSteps(
  min: number,
  max: number,
  decimals: number,
  ramp: readonly string[],
  locale: Locale,
): { steps: Step[]; edges: number[] | null } {
  const colorAt = (i: number, count: number) => ramp[count === 1 ? Math.floor(ramp.length / 2) : Math.round((i * (ramp.length - 1)) / (count - 1))];
  const fmt = (v: number) => v.toFixed(decimals);

  if (min === max) {
    return { steps: [{ lo: min, hi: max, bandLo: min - 0.5, bandHi: max + 0.5, label: fmt(min), color: colorAt(0, 1) }], edges: null };
  }

  if (decimals === 0) {
    // Whole numbers (months): each step is a run of whole values, as even as possible.
    const span = max - min + 1;
    const count = Math.min(STEP_COUNT, span);
    const sizes = Array.from({ length: count }, () => Math.floor(span / count));
    // Spare values go to the two ends first, then inwards.
    for (let i = 0, spare = span % count; spare > 0; i++, spare--) {
      sizes[i % 2 === 0 ? i / 2 : count - 1 - (i - 1) / 2] += 1;
    }
    const steps: Step[] = [];
    let lo = min;
    for (let i = 0; i < count; i++) {
      const hi = lo + sizes[i] - 1;
      steps.push({ lo, hi, bandLo: lo - 0.5, bandHi: hi + 0.5, label: lo === hi ? fmt(lo) : `${fmt(lo)}–${fmt(hi)}`, color: colorAt(i, count) });
      lo = hi + 1;
    }
    return { steps, edges: null };
  }

  // Continuous: five equal steps between the lowest and highest value, with the break points
  // rounded to the file's own precision so the legend shows exactly where each step starts.
  const edges: number[] = [];
  for (let i = 0; i <= STEP_COUNT; i++) {
    const edge = i === STEP_COUNT ? max : round(min + ((max - min) * i) / STEP_COUNT, decimals);
    if (edges.length === 0 || edge > edges[edges.length - 1]) edges.push(edge);
  }
  const count = edges.length - 1;
  const steps: Step[] = [];
  for (let i = 0; i < count; i++) {
    steps.push({ lo: edges[i], hi: edges[i + 1], bandLo: edges[i], bandHi: edges[i + 1], label: translate(locale, "map.step.range", { lo: fmt(edges[i]), hi: fmt(edges[i + 1]) }), color: colorAt(i, count) });
  }
  return { steps, edges };
}

/** Check a layer file and prepare it for drawing. Says plainly why when it cannot be drawn. */
export function parseLayer(id: MapLayerId, raw: LoadedMapLayer, locale: Locale = "en"): ParseResult {
  const file: unknown = raw;
  if (!isRecord(file)) return { ok: false, reason: translate(locale, "map.parse.shape") };

  const years = Array.isArray(file.years) ? file.years.filter(isFiniteNumber) : [];
  if (years.length === 0) return { ok: false, reason: translate(locale, "map.parse.noYears") };
  if (!Array.isArray(file.grid) || file.grid.length === 0) return { ok: false, reason: translate(locale, "map.parse.noGrid") };

  const placed: { lat: number; lon: number; values: (number | null)[] }[] = [];
  let skipped = 0;
  for (const entry of file.grid as unknown[]) {
    if (!isRecord(entry) || !isFiniteNumber(entry.lat) || !isFiniteNumber(entry.lon) || !Array.isArray(entry.values)) {
      skipped += 1;
      continue;
    }
    const list = entry.values as unknown[];
    // values[i] matches years[i]; anything missing or not a number is "no data" for that year.
    placed.push({ lat: entry.lat, lon: entry.lon, values: years.map((_, i) => (isFiniteNumber(list[i]) ? list[i] : null)) });
  }

  const all: number[] = [];
  for (const cell of placed) for (const v of cell.values) if (v !== null) all.push(v);
  if (placed.length === 0 || all.length === 0) return { ok: false, reason: translate(locale, "map.parse.noNumbers") };

  const lats = uniqueSorted(placed.map((c) => c.lat));
  const lons = uniqueSorted(placed.map((c) => c.lon));
  const gapLat = smallestGap(lats);
  const gapLon = smallestGap(lons);
  const stepLat = gapLat ?? gapLon ?? 0.1;
  const stepLon = gapLon ?? gapLat ?? 0.1;
  const midLat = (lats[0] + lats[lats.length - 1]) / 2;
  const cellKm = Math.round(((stepLat + stepLon * Math.cos((midLat * Math.PI) / 180)) / 2) * KM_PER_DEG);

  const northFirst = [...lats].reverse();
  const cells: Cell[] = placed
    .map((c) => ({ ...c, row: northFirst.indexOf(round(c.lat, 4)), col: lons.indexOf(round(c.lon, 4)) }))
    .sort((a, b) => a.row - b.row || a.col - b.col)
    .map((c, index) => ({ ...c, index }));

  let min = all[0];
  let max = all[0];
  for (const v of all) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const decimals = decimalsOf(all);
  const { steps, edges } = buildSteps(min, max, decimals, LAYER_RAMP[id], locale);

  const legend = isRecord(file.legend) ? file.legend : {};
  const meta = isRecord(file._meta) ? file._meta : {};
  const sources = Array.isArray(file.sources) ? (file.sources as unknown[]).filter(isSource) : [];

  return {
    ok: true,
    layer: {
      id,
      title: typeof file.title === "string" && file.title.trim() ? file.title.trim() : layerLabel(locale, id),
      unit: typeof file.unit === "string" && file.unit.trim() ? file.unit.trim() : null,
      years,
      cells,
      rows: lats.length,
      cols: lons.length,
      stepLat,
      stepLon,
      cellKm,
      min,
      max,
      decimals,
      steps,
      edges,
      changesOverTime: years.length > 1 && cells.some((c) => c.values.some((v) => v !== c.values[0])),
      mock: meta.mock === true,
      legendLow: typeof legend.low === "string" && legend.low.trim() ? legend.low.trim() : null,
      legendHigh: typeof legend.high === "string" && legend.high.trim() ? legend.high.trim() : null,
      sources: sources.length > 0 ? sources : null,
      skipped,
    },
  };
}

/** Which legend step a value falls in (each step includes its lowest value). */
export function stepIndexOf(layer: ParsedLayer, value: number): number {
  for (let i = layer.steps.length - 1; i > 0; i--) {
    if (value >= layer.steps[i].lo) return i;
  }
  return 0;
}

export function formatValue(layer: ParsedLayer, value: number): string {
  return value.toFixed(layer.decimals);
}

/** The two ends of a unit written "index 0–1" ({ lo: "0", hi: "1" }); null for any other unit. */
export function indexRange(unit: string | null): { lo: string; hi: string } | null {
  const match = unit?.trim().match(/^index\s+(-?\d+(?:\.\d+)?)\s*[–-]\s*(-?\d+(?:\.\d+)?)$/i);
  return match ? { lo: match[1], hi: match[2] } : null;
}

/** The unit as it reads after a value: "1 month", "4 months", "out of 1". Units we do not know are left alone. */
export function unitAfter(value: number, unit: string | null, locale: Locale = "en"): string {
  if (!unit) return "";
  // A score that starts at 0 reads best as "0.72 out of 1"; the word "index" means little to a grower.
  const range = indexRange(unit);
  if (range && Number(range.lo) === 0) return translate(locale, "map.unit.outOf", { hi: range.hi });
  // Singular for one: English "months" -> "month", Spanish "meses" -> "mes", "días" -> "día".
  return value === 1 ? unit.replace(/^(month|day|week|year)s\b/, "$1").replace(/^(mes)es(?=\s|$)/, "$1").replace(/^(día|semana|año)s(?=\s|$)/, "$1") : unit;
}

/** "4 months", "0.72 out of 1"; just the number when the file has no unit. */
export function valueWithUnit(layer: ParsedLayer, value: number, locale: Locale = "en"): string {
  const unit = unitAfter(value, layer.unit, locale);
  return unit ? `${formatValue(layer, value)} ${unit}` : formatValue(layer, value);
}

/** "35.25° N, 80.65° W" */
export function formatLatLon(lat: number, lon: number, locale: Locale = "en"): string {
  const ns = translate(locale, lat >= 0 ? "map.dir.N" : "map.dir.S");
  const ew = translate(locale, lon >= 0 ? "map.dir.E" : "map.dir.W");
  return `${Math.abs(lat).toFixed(2)}° ${ns}, ${Math.abs(lon).toFixed(2)}° ${ew}`;
}

/** "2015–2025", or "2015" for a single year. */
export function yearSpan(years: readonly number[]): string {
  if (years.length === 0) return "";
  let first = years[0];
  let last = years[0];
  for (const y of years) {
    if (y < first) first = y;
    if (y > last) last = y;
  }
  return first === last ? String(first) : `${first}–${last}`;
}

/** "0.1° cells (about 10 km)" */
export function cellSizeInWords(layer: ParsedLayer, locale: Locale = "en"): string {
  const deg =
    layer.stepLat === layer.stepLon
      ? `${layer.stepLat}°`
      : translate(locale, "map.cells.by", { lat: String(layer.stepLat), lon: String(layer.stepLon) });
  return translate(locale, "map.cells.size", { deg, km: layer.cellKm });
}

export type YearStats = {
  /** Lowest and highest value in that year. */
  min: number;
  max: number;
  /** Cells in each legend step. */
  counts: number[];
  /** Cells with a number that year. */
  valid: number;
};

export function yearStats(layer: ParsedLayer, yearIndex: number): YearStats | null {
  const counts = layer.steps.map(() => 0);
  let min = Infinity;
  let max = -Infinity;
  let valid = 0;
  for (const cell of layer.cells) {
    const v = cell.values[yearIndex];
    if (v === null || v === undefined) continue;
    valid += 1;
    if (v < min) min = v;
    if (v > max) max = v;
    counts[stepIndexOf(layer, v)] += 1;
  }
  return valid === 0 ? null : { min, max, counts, valid };
}

/** The grid cell that contains a point, or null when the point lies outside the grid. */
export function cellAt(layer: ParsedLayer, lat: number, lon: number): Cell | null {
  let best: Cell | null = null;
  let bestDistance = Infinity;
  for (const cell of layer.cells) {
    const dLat = Math.abs(cell.lat - lat);
    const dLon = Math.abs(cell.lon - lon);
    if (dLat > layer.stepLat / 2 + 1e-9 || dLon > layer.stepLon / 2 + 1e-9) continue;
    const distance = dLat * dLat + dLon * dLon;
    if (distance < bestDistance) {
      best = cell;
      bestDistance = distance;
    }
  }
  return best;
}
