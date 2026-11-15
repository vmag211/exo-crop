// Which months of the year a finding is about, read from the finding itself and never made up.
// Pure, no I/O, safe anywhere. Used by the calendar ribbon on /honduras and by each chapter's
// "Dec to Apr" tag.
//
// Order of evidence, strongest first:
//   1. The chart's own month data (the 12-value cover list of a "months" chart, the two dry-spell
//      series of a "monthlyBars" chart, the month range named in a "line" chart's metric).
//   2. The months the finding's headline names ("bare from December to April", "in May").
//   3. Nothing: the finding is not marked on the calendar.

import { monthLong, monthShort } from "@/components/shared/seasons";
import type { Locale } from "@/lib/i18n/locales";
import { translate } from "@/lib/i18n/translate";
import type { Finding } from "@/lib/types";

// The English names are also what the headline parser below looks for. namedMonths() reads English and
// Spanish month names, so it keeps working whichever language a finding's headline is written in.
export const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
export const MONTH_LONG = [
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

export type MonthMark = {
  /** 0 = January ... 11 = December, ascending, no repeats. */
  months: number[];
  /** Where the months were read from. */
  basis: "chart" | "headline";
};

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function twelveNumbers(value: unknown): number[] | null {
  return Array.isArray(value) && value.length === 12 && value.every((v) => typeof v === "number" && Number.isFinite(v))
    ? (value as number[])
    : null;
}

/** The inclusive run of months from `from` to `to`, running on past December when `to` is earlier in the year. */
function monthRun(from: number, to: number): number[] {
  const out: number[] = [];
  for (let m = from; ; m = (m + 1) % 12) {
    out.push(m);
    if (m === to || out.length === 12) break;
  }
  return out;
}

const sortedUnique = (months: Iterable<number>) => [...new Set(months)].sort((a, b) => a - b);

/** "Dec to Apr", "Jul to Aug", "May", "All year", or "Mar to Apr, Sep" (runs are read round the year end). */
export function describeMonths(months: readonly number[], locale: Locale = "en"): string {
  const set = new Set(months);
  if (set.size === 0) return "";
  if (set.size === 12) return translate(locale, "honduras.months.all");
  const short = monthShort(locale);
  const runs: string[] = [];
  for (let i = 0; i < 12; i++) {
    if (!set.has(i) || set.has((i + 11) % 12)) continue;
    let end = i;
    while (set.has((end + 1) % 12)) end = (end + 1) % 12;
    runs.push(end === i ? short[i] : translate(locale, "honduras.months.to", { from: short[i], to: short[end] }));
  }
  return runs.join(", ");
}

// ---- 1. the chart's month data ----

function fromChart(finding: Finding): number[] | null {
  const data = record(finding.chart?.data);
  if (!data) return null;

  switch (finding.chart.kind) {
    case "months": {
      // The months the chart itself marks as bare soil.
      const cover = data.cover;
      if (!Array.isArray(cover) || cover.length !== 12) return null;
      const bare = cover.flatMap((c, i) => (c === "bare" ? [i] : []));
      return bare.length > 0 ? bare : null;
    }
    case "monthlyBars": {
      // Where dry spells became more common between the two periods: months whose rise is more than
      // half of the biggest rise. Needs both dry-spell series; without them nothing is marked from the chart.
      const series = Array.isArray(data.series) ? data.series : [];
      const find = (key: string) => {
        const entry = series.map(record).find((s) => s?.key === key);
        return entry ? twelveNumbers(entry.values) : null;
      };
      const early = find("drySpellEarly");
      const recent = find("drySpellRecent");
      if (!early || !recent) return null;
      const rise = recent.map((v, i) => v - early[i]);
      const biggest = Math.max(...rise);
      if (!(biggest > 0)) return null;
      return rise.flatMap((r, i) => (r * 2 > biggest ? [i] : []));
    }
    case "line": {
      // "May–October rainfall": the season the yearly totals add up.
      const metric = typeof data.metric === "string" ? data.metric : "";
      const found = namedMonths(metric);
      return found.length > 0 ? found : null;
    }
    default:
      return null;
  }
}

// ---- 2. the months a sentence names ----

// Spanish month names are words in a sentence ("de diciembre a abril"), so a lower-case form counts too.
const SPANISH_LONG = monthLong("es");
const SPANISH_NAMES = [...SPANISH_LONG, ...SPANISH_LONG.map((m) => m[0].toUpperCase() + m.slice(1)), "setiembre", "Setiembre"];
const MONTH_WORDS = `(${MONTH_LONG.join("|")}|${MONTH_SHORT.filter((m) => m !== "May").join("|")}|${SPANISH_NAMES.join("|")})`;
const NAME = new RegExp(`\\b${MONTH_WORDS}\\b`, "g");
const MONTH_INDEX = (word: string): number => {
  const long = MONTH_LONG.findIndex((m) => m === word);
  if (long >= 0) return long;
  const short = MONTH_SHORT.findIndex((m) => m === word);
  if (short >= 0) return short;
  const spanish = word.toLowerCase();
  return spanish === "setiembre" ? 8 : SPANISH_LONG.findIndex((m) => m === spanish);
};
/** Text between two month names that makes them a range: "December to April", "May–October", "de enero a marzo". */
const RANGE_JOINER = /^\s*(?:to|through|until|a|al|hasta|–|—|-)\s*$/;

/**
 * Months named in a sentence, in the order written. "December to April" and "May–October" are ranges
 * (and may run past December); "March and April" are two single months. Case matters: only a
 * capitalised "May" counts.
 */
export function namedMonths(text: string): number[] {
  const found: { index: number; at: number; end: number }[] = [];
  for (const match of text.matchAll(NAME)) {
    const index = MONTH_INDEX(match[1]);
    if (index >= 0 && match.index !== undefined) found.push({ index, at: match.index, end: match.index + match[0].length });
  }
  const months: number[] = [];
  for (let i = 0; i < found.length; i++) {
    const next = found[i + 1];
    if (next && RANGE_JOINER.test(text.slice(found[i].end, next.at))) {
      months.push(...monthRun(found[i].index, next.index));
      i++;
    } else {
      months.push(found[i].index);
    }
  }
  return sortedUnique(months);
}

/** The months this finding is about, or null when neither its chart nor its headline names any. */
export function monthsOf(finding: Finding): MonthMark | null {
  const chart = fromChart(finding);
  if (chart && chart.length > 0) return { months: sortedUnique(chart), basis: "chart" };
  const headline = typeof finding.headline === "string" ? namedMonths(finding.headline) : [];
  return headline.length > 0 ? { months: headline, basis: "headline" } : null;
}
