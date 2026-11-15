// Rotations as data. Pure, no I/O.
//
// Two shapes of the same rotation are used:
//  - `years`: for each year of the cycle, the crop keys PLANTED in that calendar year (keys of cropFacts).
//    A winter crop (wheat) planted in year i is harvested in year i+1; the cycle repeats. A year with
//    nothing planted is an empty list (a fallow year).
//  - `sequence`: display names in field order, the way the season bars and the rotation title read:
//    each year's HARVESTED crops, then the cover crop sown that fall ("corn", "cereal rye", "soybean",
//    "cereal rye"). Every name is one that `cropKind` (src/components/shared/crops.ts) recognises.
// This file converts between them and names a rotation. It ports pipeline/rotation/catalog.py.

import { layoutSeasons } from "../../../components/shared/seasons";
import type { Region } from "../../regions";
import { calendarGroup, crop, normalizeCrop } from "./cropFacts";

export type Years = string[][];

/** Regions that call corn "maize" in names and season bars, as the temperate catalog does. */
const CHINA_REGIONS: readonly Region[] = ["north-china-plain", "northeast-china", "loess-plateau", "yangtze"];

/** The display name of a fallow year in a sequence: the season layout skips to the next year's windows after it. */
export const FALLOW_YEAR = "fallow year";

const FALLOW_RE = /fallow|\bbare\b/i;

export const isWinter = (key: string): boolean => crop(key).lifecycle.startsWith("winter");
export const isPerennial = (key: string): boolean => crop(key).lifecycle === "perennial";
export const isCover = (key: string): boolean => crop(key).kind === "cover";

/** The lowercase name a crop carries in a sequence for a region (what `cropKind` recognises). */
export function displayOf(key: string, region: Region): string {
  if (key === "sorghum" && calendarGroup(region) === "tropics") return "sorghum";
  if (key === "corn" && (region === "temperate" || CHINA_REGIONS.includes(region))) return "maize";
  return crop(key).display;
}

const titleOf = (key: string, region: Region): string => crop(key).titleName ?? displayOf(key, region);

const upper = (s: string): string => s.slice(0, 1).toUpperCase() + s.slice(1);

/**
 * `years` for a sequence that has "fallow year" entries. A fallow year skips to the next year's planting
 * windows rather than adding a calendar year, so the sequence cannot be read one entry per year: lay it
 * out on the calendar (src/components/shared/seasons.ts) and read off the year each crop is planted in.
 */
function yearsFromLayout(sequence: readonly string[], region: Region): { years: Years; notes: string[] } {
  const cycle = layoutSeasons(sequence, region, 12);
  const layout = layoutSeasons(sequence, region, cycle.cycleMonths);
  const n = Math.max(1, Math.round(layout.cycleMonths / 12));
  const years: Years = Array.from({ length: n }, () => []);
  const seen = new Set<string>();
  for (const seg of layout.segments) {
    if (seg.kind === "bare") continue;
    const key = seg.kind === "dcsoy" ? "soybean-dc" : normalizeCrop(seg.name, region);
    if (!key) continue;
    const planted = seg.fullStart ?? seg.start;
    const idx = ((Math.floor(planted / 12) % n) + n) % n;
    const id = `${idx}:${key}`;
    if (seen.has(id)) continue;
    seen.add(id);
    years[idx].push(key);
  }
  const notes = layout.unknown.map((name) => `Crop '${name}' is not in the crop facts table and was left out of the scores.`);
  return { years, notes };
}

/** Regions where winter wheat and a summer crop share one year as a double crop (wheat, then maize or rice). */
const DOUBLE_CROP_REGIONS: readonly Region[] = ["north-china-plain", "yangtze"];
const SUMMER_AFTER_WHEAT = ["corn", "maize", "rice", "soybean-dc", "sorghum"];

/**
 * In a double-crop region, a sequence made only of winter wheat and summer crops, each wheat followed (in
 * harvest order, wrapping the loop) by one summer crop, is read as one double crop per year: the wheat cut in
 * June and the crop sown after it. "wheat, maize" is one year, not two. Null when the sequence is not of that
 * shape, so the usual one-crop-per-year reading applies.
 */
function doubleCropYears(keys: readonly string[], region: Region): Years | null {
  if (!DOUBLE_CROP_REGIONS.includes(region) || keys.length < 2 || keys.length % 2 !== 0) return null;
  if (!keys.every((k) => k === "wheat" || SUMMER_AFTER_WHEAT.includes(k))) return null;
  const n = keys.length;
  const pairs: string[] = [];
  for (let i = 0; i < n; i++) {
    if (keys[i] !== "wheat") continue;
    const next = keys[(i + 1) % n];
    if (!SUMMER_AFTER_WHEAT.includes(next)) return null;
    pairs.push(next);
  }
  if (pairs.length * 2 !== n) return null;
  // Pair i: wheat harvested in year i (sown the autumn of year i-1), then its summer crop planted in year i.
  const m = pairs.length;
  const years: Years = Array.from({ length: m }, () => []);
  pairs.forEach((summer, i) => {
    years[i].push(summer);
    years[(i - 1 + m) % m].push("wheat");
  });
  return years;
}

/**
 * Turn a display sequence (one entry per crop, in harvest order) into `years`. A soybean straight after
 * wheat is a double-crop soybean, planted in the year after the wheat's harvest year began; its wheat
 * was sown the autumn before. Unknown crops are dropped and reported in `notes`.
 */
export function sequenceToYears(
  sequence: readonly string[],
  region: Region,
): { years: Years; notes: string[] } {
  if (sequence.some((name) => typeof name === "string" && name.trim().toLowerCase() === FALLOW_YEAR)) {
    return yearsFromLayout(sequence, region);
  }
  const notes: string[] = [];
  const entries: string[] = []; // crop keys, or FALLOW_YEAR
  for (const name of sequence) {
    if (typeof name === "string" && FALLOW_RE.test(name)) {
      entries.push(FALLOW_YEAR);
      continue;
    }
    const key = normalizeCrop(name, region);
    if (!key) {
      notes.push(`Crop '${name}' is not in the crop facts table and was left out of the scores.`);
      continue;
    }
    entries.push(key);
  }
  const keys = entries.map((k, i) => {
    if (k !== "soybean" || entries.length < 2) return k;
    return entries[(i - 1 + entries.length) % entries.length] === "wheat" ? "soybean-dc" : k;
  });
  const paired = doubleCropYears(keys, region);
  if (paired) return { years: paired, notes };

  type Slot = { cash: string[]; covers: string[] }; // one harvest year
  const slots: Slot[] = [];
  const leadingCovers: string[] = [];
  for (const k of keys) {
    if (k === FALLOW_YEAR) {
      slots.push({ cash: [], covers: [] });
      continue;
    }
    if (isCover(k)) {
      const last = slots[slots.length - 1];
      if (last) last.covers.push(k);
      else leadingCovers.push(k);
      continue;
    }
    if (k === "soybean-dc") {
      const last = slots[slots.length - 1];
      if (last && last.cash.includes("wheat") && !last.cash.includes("soybean-dc")) {
        last.cash.push(k);
        continue;
      }
    }
    slots.push({ cash: [k], covers: [] });
  }
  // A cover listed first belongs to the end of the loop (sown after the last crop).
  if (leadingCovers.length && slots.length) slots[slots.length - 1].covers.push(...leadingCovers);

  const n = slots.length;
  const years: Years = Array.from({ length: n }, () => []);
  slots.forEach((slot, i) => {
    for (const k of slot.cash) years[isWinter(k) && n > 1 ? (i - 1 + n) % n : i].push(k);
    for (const k of slot.covers) years[i].push(k);
  });
  return { years, notes };
}

/** Cash and forage crops grouped by the cycle year they are HARVESTED in (a winter crop moves to the next year). */
export function harvestYears(years: Years): string[][] {
  const n = years.length;
  const out: string[][] = years.map(() => []);
  years.forEach((yr, i) => {
    for (const k of yr) {
      if (isCover(k)) continue;
      // A winter crop is cut early in its harvest year, so it comes first (in a one-year cycle too:
      // "wheat, then maize" for a double crop).
      if (isWinter(k)) out[n > 1 ? (i + 1) % n : i].unshift(k);
      else out[i].push(k);
    }
  });
  return out;
}

/**
 * Display sequence in field order: each year's harvested crops, then the cover crops sown that fall.
 * A year with nothing in it reads "fallow year".
 */
export function yearsToSequence(years: Years, region: Region): string[] {
  const harvest = harvestYears(years);
  const out: string[] = [];
  years.forEach((yr, i) => {
    const names = harvest[i].map((k) => displayOf(k, region));
    const covers = yr.filter(isCover).map((k) => displayOf(k, region));
    if (names.length === 0 && covers.length === 0 && !yr.some(isPerennial)) out.push(FALLOW_YEAR);
    else out.push(...names, ...covers);
  });
  return out;
}

/** 'Corn → Wheat / double-crop soybean + cereal rye cover': the title of a rotation. */
export function rotationName(years: Years, region: Region): string {
  const covers: string[] = [];
  for (const yr of years) {
    for (const k of yr) {
      if (isCover(k)) {
        const nm = titleOf(k, region);
        if (!covers.includes(nm)) covers.push(nm);
      }
    }
  }
  const harvest = harvestYears(years);
  const parts: string[] = [];
  const hasCrop = harvest.some((h) => h.length > 0);
  harvest.forEach((cash, i) => {
    if (cash.length > 0) {
      parts.push(cash.map((k, j) => (j === 0 ? upper(titleOf(k, region)) : titleOf(k, region))).join(" / "));
    } else if (hasCrop && !years[i].some(isPerennial)) {
      parts.push("Fallow");
    }
  });
  // Collapse runs of the same perennial ("Hay → Hay → Hay" -> "Hay (3 years)").
  const collapsed: string[] = [];
  for (let i = 0; i < parts.length; ) {
    let j = i;
    while (j + 1 < parts.length && parts[j + 1] === parts[i]) j++;
    const run = j - i + 1;
    if (run === 1) collapsed.push(parts[i]);
    else if (parts[i].endsWith(")")) collapsed.push(`${parts[i].slice(0, -1)}, ${run} years)`);
    else collapsed.push(`${parts[i]} (${run} years)`);
    i = j + 1;
  }
  let name = collapsed.length > 0 ? collapsed.join(" → ") : "Fallow";
  if (collapsed.length === 1 && years.length === 1 && !isPerennial(years[0][0] ?? "corn")) name += " every year";
  if (covers.length > 0) name = `${name.replace(/ every year$/, "")} + ${covers.join(" and ")} cover`;
  return name;
}

/** Same cycle up to which year it starts in and the order of crops within a year. */
export function sameCycle(a: Years, b: Years): boolean {
  if (a.length !== b.length) return false;
  const norm = (ys: Years) => ys.map((y) => [...y].sort().join("|"));
  const nb = norm(b);
  for (let shift = 0; shift < a.length; shift++) {
    const rotated = [...a.slice(shift), ...a.slice(0, shift)];
    const na = norm(rotated);
    if (na.every((v, i) => v === nb[i])) return true;
  }
  return false;
}
