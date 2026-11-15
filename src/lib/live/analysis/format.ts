// Plain-language text helpers for the live findings. Pure.

export const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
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
];

/**
 * Months as words. Contiguous runs (also across the new year) read "November to April"; a run of two
 * reads "June and July"; separate runs are joined with commas and "and".
 * [12, 1, 2, 3, 4] -> "December to April"; [7] -> "July"; all twelve -> "all year".
 */
export function monthSpan(months: number[]): string {
  const ms = [...new Set(months)].sort((a, b) => a - b);
  if (ms.length === 0) return "";
  if (ms.length === 12) return "all year";
  const runs: number[][] = [];
  for (const m of ms) {
    const last = runs[runs.length - 1];
    if (last && m === last[last.length - 1] + 1) last.push(m);
    else runs.push([m]);
  }
  if (runs.length > 1 && runs[0][0] === 1 && runs[runs.length - 1][runs[runs.length - 1].length - 1] === 12) {
    const tail = runs.pop() as number[];
    runs[0] = [...tail, ...runs[0]];
  }
  const parts = runs.map((r) => {
    if (r.length === 1) return MONTH_LONG[r[0] - 1];
    if (r.length === 2) return `${MONTH_LONG[r[0] - 1]} and ${MONTH_LONG[r[1] - 1]}`;
    return `${MONTH_LONG[r[0] - 1]} to ${MONTH_LONG[r[r.length - 1] - 1]}`;
  });
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** "04-28" -> "April 28". */
export function monthDayWords(md: string): string {
  const [m, d] = md.split("-").map(Number);
  return `${MONTH_LONG[m - 1]} ${d}`;
}

export type Units = "us" | "metric";

/** A length of rain: "1.3 inches" or "51 mm". Under the rounding step it reads "under 0.1 inch" / "under 1 mm". */
export function lengthText(mm: number, units: Units): string {
  if (units === "us") {
    const t = (mm / 25.4).toFixed(1);
    if (t === "0.0") return "under 0.1 inch";
    return `${t} ${t === "1.0" ? "inch" : "inches"}`;
  }
  const r = Math.round(mm);
  return r === 0 ? "under 1 mm" : `${r} mm`;
}

/** lengthText with "about " in front, except where it already says "under". */
export function aboutLength(mm: number, units: Units): string {
  const t = lengthText(mm, units);
  return t.startsWith("under") ? t : `about ${t}`;
}

/** A temperature given in °C: "95 °F" for us, "35 °C" for metric. */
export function tempText(c: number, units: Units): string {
  return units === "us" ? `${Math.round((c * 9) / 5 + 32)} °F` : `${Math.round(c)} °C`;
}

/** 6 -> "6", 6.04 -> "6", 6.5 -> "6.5". */
export function trimNumber(v: number, digits = 1): string {
  return String(Number(v.toFixed(digits)));
}

/** A count with its noun, singular at exactly 1: plural(1, "day") -> "1 day", plural(5, "day") -> "5 days". */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function capitalize(s: string): string {
  return s.length === 0 ? s : s[0].toUpperCase() + s.slice(1);
}
