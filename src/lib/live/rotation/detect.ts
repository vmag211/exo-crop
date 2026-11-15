// Name the rotation a field follows from its crop history, and say what a region usually grows when
// there is no history. Pure, no I/O. Ports detect_rotation in pipeline/sources/cdl.py.
//
// `history` is what the USDA Cropland Data Layer (https://www.nass.usda.gov/Research_and_Science/Cropland/SARS1a.php)
// recorded at the point each year: either raw CDL class names ("Corn", "Dbl Crop WinWht/Soybeans",
// "Fallow/Idle Cropland") or the short keys the pipeline writes ("corn", "wheat/soybean", "hay").

import type { Region } from "../../regions";
import { ASSUMED } from "./assumed";
import { displayOf, harvestYears, isWinter, yearsToSequence } from "./years";

export type HistoryEntry = { year: number; crop: string };

/** Years used to name the rotation (the most recent ones that have a record). */
const ROTATION_WINDOW = 10;

type Class =
  | { type: "noncrop" }
  | { type: "fallow" }
  | { type: "grass" }
  | { type: "crop"; key: string };

const NON_CROP = /forest|shrub|barren|developed|\bwater\b|wetland|no data|background|cloud|nonag|undefined|ice\/snow|aquaculture|christmas tree/;
const SMALL_GRAIN = /wheat|winwht|barley|oats|triticale|durum|rye/;

/** One history entry as a rotation key: a facts-style key ("corn", "wheat/soybean", "peanuts"), or not a crop year. */
function classify(raw: string): Class {
  const s = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (!s || NON_CROP.test(s)) return { type: "noncrop" };
  if (/fallow|idle/.test(s)) return { type: "fallow" };
  if (/pasture|grassland|^grass$|^grass\b/.test(s)) return { type: "grass" };
  // A winter grain followed by a summer crop in one year ("Dbl Crop WinWht/Soybeans", "wheat/soybean").
  const dbl = /^(?:dbl crop )?([a-z ]+?)\s*\/\s*([a-z ]+)$/.exec(s);
  if (dbl && SMALL_GRAIN.test(dbl[1])) {
    const second = dbl[2];
    if (/soy/.test(second)) return { type: "crop", key: "wheat/soybean" };
    if (/corn|maize/.test(second)) return { type: "crop", key: "corn" };
    if (/sorghum/.test(second)) return { type: "crop", key: "sorghum" };
    if (/cotton/.test(second)) return { type: "crop", key: "cotton" };
  }
  if (/^dbl crop /.test(s)) {
    if (/corn/.test(s)) return { type: "crop", key: "corn" };
    if (/soy/.test(s)) return { type: "crop", key: "soybean" };
    if (/sorghum/.test(s)) return { type: "crop", key: "sorghum" };
    if (/cotton/.test(s)) return { type: "crop", key: "cotton" };
  }
  if (/alfalfa/.test(s)) return { type: "crop", key: "alfalfa" };
  if (/\bhay\b/.test(s)) return { type: "crop", key: "hay" };
  if (/sorghum|maicillo/.test(s)) return { type: "crop", key: "sorghum" };
  if (/silage/.test(s) && /corn|maize/.test(s)) return { type: "crop", key: "corn silage" };
  if (/maize/.test(s)) return { type: "crop", key: "maize" };
  if (/corn/.test(s)) return { type: "crop", key: "corn" };
  if (/soy/.test(s)) return { type: "crop", key: "soybean" };
  if (/wheat|barley|triticale/.test(s)) return { type: "crop", key: "wheat" };
  if (/cotton/.test(s)) return { type: "crop", key: "cotton" };
  if (/\brice\b/.test(s)) return { type: "crop", key: "rice" };
  if (/\bbeans?\b|frijol/.test(s)) return { type: "crop", key: "beans" };
  if (/rye/.test(s)) return { type: "crop", key: "cereal rye" };
  if (/clover/.test(s)) return { type: "crop", key: "crimson clover" };
  if (/vetch/.test(s)) return { type: "crop", key: "hairy vetch" };
  // A real crop the facts table has no row for (peanuts, tobacco, sunflower, ...): kept by name so the
  // rotation still reads right; the scoring leaves it out and says so.
  return { type: "crop", key: s };
}

const LABELS: Record<string, string> = {
  corn: "Corn",
  soybean: "Soybean",
  wheat: "Wheat",
  "wheat/soybean": "Wheat / double-crop soybean",
  hay: "Hay",
  sorghum: "Sorghum",
  "corn silage": "Corn silage",
  "cereal rye": "Cereal rye",
};

const labelOf = (key: string): string => LABELS[key] ?? key.slice(0, 1).toUpperCase() + key.slice(1);

/** The display names a detected key stands for ("wheat/soybean" is wheat, then a double-crop soybean). */
function sequenceOf(key: string): string[] {
  if (key === "wheat/soybean") return ["wheat", "double-crop soybean"];
  if (key === "sorghum") return ["grain sorghum"];
  return [key];
}

function mostCommon(items: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const it of items) counts.set(it, (counts.get(it) ?? 0) + 1);
  let best = items[0];
  let n = 0;
  for (const [k, c] of counts) {
    if (c > n) {
      best = k;
      n = c;
    }
  }
  return best;
}

/**
 * Name the rotation from the last 10 years that have a record: for each cycle length from 1 to 4 years
 * the crop at each phase is the majority crop of the years in that phase (aligned to the latest year), and
 * the cycle that explains the most years wins, with a small penalty per extra year so a shorter cycle wins
 * a tie. Years that are not cropland (developed, forest, fallow, pasture) are ignored for the names but
 * count as misses. With no cropland at all the sequence is empty: callers use `assumedHistory`.
 */
export function detectRotation(history: readonly HistoryEntry[]): { label: string; sequence: string[] } {
  const recent = history
    .filter((h) => h && typeof h.crop === "string" && h.crop.trim() !== "" && Number.isFinite(h.year))
    .slice()
    .sort((a, b) => a.year - b.year)
    .slice(-ROTATION_WINDOW);
  if (recent.length === 0) return { label: "No crop record", sequence: [] };

  const classes = recent.map((h) => classify(h.crop));
  const cropKeys = classes.map((c) => (c.type === "crop" ? c.key : null));
  const nCrop = cropKeys.filter((k) => k !== null).length;
  if (nCrop < recent.length / 2) {
    const notCrop = classes.filter((c) => c.type !== "crop");
    const grass = notCrop.filter((c) => c.type === "grass").length;
    if (grass > 0 && grass * 2 >= notCrop.length) return { label: "Pasture or hay", sequence: ["hay"] };
    return { label: "No cropland recorded", sequence: [] };
  }

  const rev = cropKeys.slice().reverse(); // phase 0 = the most recent year
  let best = { score: -1, period: 1, cycleRev: [rev.find((k) => k !== null) as string], match: 0 };
  for (let p = 1; p <= Math.min(4, Math.floor(rev.length / 2)); p++) {
    const cycleRev: string[] = [];
    let ok = true;
    for (let j = 0; j < p; j++) {
      const phase = rev.filter((k, i) => i % p === j && k !== null) as string[];
      if (phase.length === 0) {
        ok = false;
        break;
      }
      cycleRev.push(mostCommon(phase));
    }
    if (!ok) continue;
    const hits = rev.filter((k, i) => k === cycleRev[i % p]).length;
    const match = hits / rev.length;
    const score = match - 0.04 * (p - 1);
    if (score > best.score + 1e-9) best = { score, period: p, cycleRev: cycleRev.slice(), match };
  }
  let cycle = best.cycleRev.slice().reverse();
  const match = best.match;
  if (new Set(cycle).size === 1) cycle = cycle.slice(0, 1);
  else {
    // Start at corn if present, else the most common crop, for a stable label.
    const lead = cycle.includes("corn") ? "corn" : mostCommon(cropKeys.filter((k): k is string => k !== null));
    const i = cycle.indexOf(lead);
    if (i > 0) cycle = [...cycle.slice(i), ...cycle.slice(0, i)];
  }

  let label: string;
  if (cycle.length === 1) {
    label = cycle[0].includes("/") ? `${labelOf(cycle[0])} every year` : `Continuous ${labelOf(cycle[0]).toLowerCase()}`;
  } else {
    label = cycle.map(labelOf).join(" → ");
  }
  if (match < 0.6) {
    // "Mixed: mostly Continuous wheat" reads badly: drop the word "Continuous" after "mostly".
    label = `Mixed: mostly ${cycle.length === 1 && !cycle[0].includes("/") ? labelOf(cycle[0]).toLowerCase() : label}`;
  }
  return { label, sequence: cycle.flatMap(sequenceOf) };
}

/**
 * The region's typical rotation, with a crop history that follows it, for a point that has no crop
 * record. `note` says so plainly: it is an assumption, not a measurement.
 */
export function assumedHistory(
  region: Region,
  firstYear: number,
  lastYear: number,
): { history: HistoryEntry[]; rotation: { label: string; sequence: string[] }; note: string } {
  const a = ASSUMED[region];
  const sequence = yearsToSequence(a.years, region);
  // One entry per year of the cycle, in harvest order. A year with two harvests (winter wheat, then the maize
  // or rice sown after it) is one entry, "wheat/maize", the way the USDA crop map names a double crop.
  const byYear = harvestYears(a.years)
    .map((keys) =>
      [...keys]
        .sort((x, y) => Number(isWinter(y)) - Number(isWinter(x)))
        .map((k) => displayOf(k, region))
        .join("/"),
    )
    .filter((name) => name !== "");
  const twoCropYear = byYear.some((name) => name.includes("/"));
  const perYear = twoCropYear ? byYear : sequence.length > 0 ? sequence : ["maize"];
  const history: HistoryEntry[] = [];
  for (let year = firstYear; year <= lastYear; year++) {
    history.push({ year, crop: perYear[(year - firstYear) % perYear.length] });
  }
  return {
    history,
    rotation: { label: a.label, sequence },
    note: `Assumed ${a.label.toLowerCase()}, ${a.phrase}: no field-level crop record was available for this point.`,
  };
}
