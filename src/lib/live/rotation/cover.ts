// Which months of the year a rotation keeps the soil covered. Pure, no I/O. Ports the month timeline in
// profile() of pipeline/rotation/scoring.py, using the cover months of cropFacts (the months with living
// canopy or dense cover in a typical year, moved by the region's season shift).

import type { Region } from "../../regions";
import { coverMonthsOf } from "./cropFacts";
import { sequenceToYears, type Years } from "./years";

export type CoverState = "bare" | "partial" | "crop";

export type CoverTimeline = {
  /** January..December: covered in every year of the cycle, in some years, or in none. */
  cover: CoverState[];
  /** Months (1-12) that are bare in at least half the years of the cycle. */
  bareMonths: number[];
  /** Bare months per year, averaged over the cycle. */
  barePerYear: number;
  /** Bare months per year that fall in `erosiveMonths`, averaged over the cycle. */
  erosiveBarePerYear: number;
};

/**
 * The month timeline of a rotation given as `years` (crops planted in each year of the cycle). A crop whose
 * cover months run past December carries its cover into the next year of the cycle.
 */
export function coverFromYears(
  years: Years,
  region: Region,
  shift: number,
  erosiveMonths: readonly number[] = [11, 12, 1, 2, 3],
): CoverTimeline {
  const n = Math.max(1, years.length);
  const covered = new Set<number>(); // month index on a 12*n cyclic timeline
  years.forEach((yr, i) => {
    for (const key of yr) {
      let wrapped = 0;
      let prev: number | null = null;
      for (const mo of coverMonthsOf(key, region, shift)) {
        if (prev !== null && mo < prev) wrapped = 1;
        covered.add((i * 12 + (mo - 1) + 12 * wrapped) % (12 * n));
        prev = mo;
      }
    }
  });

  const cover: CoverState[] = [];
  const bareMonths: number[] = [];
  let bareTotal = 0;
  let erosiveBare = 0;
  for (let m = 1; m <= 12; m++) {
    let coveredYears = 0;
    for (let y = 0; y < n; y++) if (covered.has(y * 12 + (m - 1))) coveredYears++;
    const bareYears = n - coveredYears;
    cover.push(bareYears === 0 ? "crop" : coveredYears === 0 ? "bare" : "partial");
    if (bareYears * 2 >= n) bareMonths.push(m);
    bareTotal += bareYears;
    if (erosiveMonths.includes(m)) erosiveBare += bareYears;
  }
  return { cover, bareMonths, barePerYear: bareTotal / n, erosiveBarePerYear: erosiveBare / n };
}

/**
 * Cover by month for a rotation given as a display sequence (as `detectRotation` and the season bars use).
 * `shift` moves the region's calendar later in the year (southern hemisphere, other rainy seasons).
 * A month is "crop" when it is covered in every year of the cycle, "partial" when covered in some years and
 * "bare" when covered in none; `bareMonths` lists the months bare in at least half the years. A sequence with
 * no crop the facts table knows is bare all year.
 */
export function coverMonthsForRotation(
  sequence: readonly string[],
  region: Region,
  shift: number,
): { cover: CoverState[]; bareMonths: number[] } {
  const { years } = sequenceToYears(sequence, region);
  const t = coverFromYears(years, region, shift);
  return { cover: t.cover, bareMonths: t.bareMonths };
}
