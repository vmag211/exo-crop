// The key figures for the "At a glance" strip: one headline number per finding, read straight from
// the finding's own chart data (the same data the finding card draws). Nothing is computed that the
// card does not also show, and every figure keeps the unit the data states. A finding whose chart
// data cannot give a number simply has no figure, and the strip skips it.

import { bareRuns, parseDateRange, parseLevel, parseLine, parseMonthlyBars, parseMonths } from "@/components/story/charts/guards";
import { decimalsOf, formatNumber, formatSigned, splitFigure } from "@/components/story/charts/scale";
import { MONTH_SHORT } from "@/components/shared/seasons";
import { FINDING_NAME, FINDING_ORDER, findingsOf } from "@/components/story/story-data";
import type { LoadedField } from "@/lib/content";
import type { Finding, FindingId, RiskLevel } from "@/lib/types";

export type KeyFigure = {
  id: FindingId;
  /** The finding's name: "Bare months". */
  label: string;
  /** The number as written, with its sign or percent: "5", "−51", "96%". */
  value: string;
  /** What the number counts, in the data's own unit: "months bare", "mm per decade", "of years in May". */
  unit: string;
  /** One line of context, from the same data: "Dec to Apr", "Dry spells 2011–2025". */
  detail: string | null;
  level: RiskLevel | null;
};

type Reading = Pick<KeyFigure, "value" | "unit" | "detail">;

const isLevel = (v: unknown): v is RiskLevel => v === "low" || v === "medium" || v === "high";

/** The percent sign belongs to the number: "% of years" -> value "96%", unit "of years". */
function withPercent(n: number, unit: string): { value: string; unit: string } {
  return unit.startsWith("%") ? { value: `${formatNumber(n, decimalsOf(n, 2))}%`, unit: unit.slice(1).trim() } : { value: formatNumber(n, decimalsOf(n, 2)), unit };
}

function monthsPhrase(at: readonly number[], months: readonly string[]): string {
  if (at.length === 1) return months[at[0]];
  if (at.length === 2) return `${months[at[0]]} and ${months[at[1]]}`;
  // A run of months in a row ("May to Jul"); scattered ones are counted.
  if (at.every((m, i) => i === 0 || m === at[i - 1] + 1)) return `${months[at[0]]} to ${months[at[at.length - 1]]}`;
  return `${at.length} months, including ${months[at[0]]}`;
}

const FULL_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The months (0 to 11) a headline names in its first sentence, matched on whole words against the
 * full name and the name the chart data uses ("May", "September"). "May to July" names June too.
 * The later sentences talk about heat days, not about the month the figure is for. "May" is matched
 * with its capital only, so the verb "may" is never read as a month.
 */
function monthsNamedIn(headline: string, months: readonly string[]): number[] {
  const sentence = headline.split(/\.\s/)[0] ?? headline;
  const found = new Set<number>();
  for (let i = 0; i < 12; i++) {
    const names = [...new Set([FULL_MONTHS[i], months[i]])].map(escapeRegExp);
    if (new RegExp(`\\b(?:${names.join("|")})\\b`, i === 4 ? "" : "i").test(sentence)) found.add(i);
  }
  const alt = FULL_MONTHS.join("|");
  for (const run of sentence.matchAll(new RegExp(`\\b(${alt}) to (${alt})\\b`, "g"))) {
    const end = FULL_MONTHS.findIndex((m) => m === run[2]);
    for (let i = FULL_MONTHS.findIndex((m) => m === run[1]), n = 0; i !== end && n < 12; n++) {
      i = (i + 1) % 12;
      found.add(i);
    }
  }
  return [...found].sort((a, b) => a - b);
}

/** "inches" -> "inch" for exactly one; every other unit is shown as written. */
const unitFor = (unitWord: string, amount: number) => (unitWord === "inches" && Math.abs(amount) === 1 ? "inch" : unitWord);

function readingOf(finding: Finding): Reading | null {
  const chart = finding.chart;
  if (typeof chart !== "object" || chart === null) return null;
  const { kind, data } = chart;
  switch (kind) {
    case "months": {
      const p = parseMonths(data);
      if (!p.ok) return null;
      return {
        value: String(p.data.bareCount),
        unit: p.data.bareCount === 1 ? "month bare" : "months bare",
        detail: bareRuns(p.data.cover, p.data.months) || null,
      };
    }
    case "dateRange": {
      const p = parseDateRange(data);
      if (!p.ok || p.data.frostFreeDays === null) return null;
      const { lastSpringFrost: spring, firstFallFrost: fall, frostFreeDays, note } = p.data;
      const day = (d: { month: number; day: number }) => `${MONTH_SHORT[d.month]} ${d.day}`;
      return {
        value: formatNumber(frostFreeDays),
        unit: frostFreeDays === 1 ? "frost-free day" : "frost-free days",
        detail: spring && fall ? `Last spring frost ${day(spring.median)}, first fall frost ${day(fall.median)}` : note,
      };
    }
    case "line": {
      const p = parseLine(data);
      if (!p.ok || !p.data.trend) return null;
      const { metric, unit, points, trend } = p.data;
      const amount = trend.perDecade;
      const first = points[0].year;
      const last = points[points.length - 1].year;
      // "in" reads as a preposition on its own; the other units ("mm") are shown as written.
      const unitWord = unit.startsWith("%") ? "percentage points" : unit === "in" ? "inches" : unit;
      // When the card says the fitted rate cannot be told apart from year-to-year swings, the tile
      // must not set a bold signed rate beside it: it says so, and keeps the rate as a plain footnote.
      const headline = typeof finding.headline === "string" ? finding.headline : "";
      const unclear = trend.direction === "flat" || /cannot be told apart|roughly steady|no clear trend/i.test(headline);
      if (unclear) {
        const size = Math.abs(amount);
        // Written like the card's headline ("about 47 mm", "about 0.2 inches"): whole numbers from 10 up.
        const text = formatNumber(size, size >= 10 ? 0 : decimalsOf(size, 1));
        return {
          value: "No clear trend",
          unit: `since ${first}`,
          detail: `About ${text} ${unitFor(unitWord, Number(text.replace(/,/g, "")))} per decade, ${metric}, ${first} to ${last}`,
        };
      }
      return {
        value: formatSigned(amount, decimalsOf(amount, 2)),
        unit: `${unitFor(unitWord, amount)} per decade`,
        detail: `${metric}, ${first} to ${last}`,
      };
    }
    case "monthlyBars": {
      const p = parseMonthlyBars(data);
      if (!p.ok) return null;
      const { months, unit, series } = p.data;
      // The recent dry-spell series is the one the story is about; heat waves come second.
      const chosen =
        series.find((s) => s.key.toLowerCase().includes("recent")) ??
        series.find((s) => !s.key.toLowerCase().includes("heat")) ??
        series[0];
      // The card's headline names the month (or run of months) the story is about, and its percent is
      // that month's value (the mean of the run); the tile shows the same, so the two agree. With no
      // month named, or none with a risk, it is the year's highest month. Either way the month goes
      // in the unit, so the number is never read as "every year".
      const headline = typeof finding.headline === "string" ? finding.headline : "";
      const named = monthsNamedIn(headline, months);
      const mean = (at: readonly number[]) => Math.round(at.reduce((sum, i) => sum + chosen.values[i], 0) / at.length);
      let at: number[];
      let peak: number;
      if (named.length > 0 && mean(named) > 0) {
        at = named;
        peak = mean(named);
      } else {
        peak = Math.max(...chosen.values);
        at = chosen.values.flatMap((v, i) => (v === peak ? [i] : []));
      }
      const shown = withPercent(peak, unit);
      if (peak <= 0) return { ...shown, detail: `${chosen.label}, none in any month` };
      return { value: shown.value, unit: `${shown.unit} in ${monthsPhrase(at, months)}`.trim(), detail: chosen.label };
    }
    case "level": {
      const p = parseLevel(data);
      if (!p.ok) return null;
      // Slope is the one reason that is a plain number; the others are sentences.
      const slope = p.data.reasons.find((r) => r.label.trim().toLowerCase() === "slope");
      if (!slope) return null;
      const { figure, rest } = splitFigure(slope.value);
      if (!figure) return null;
      // The soil is already in the field header's SOIL row, so it is never repeated in the tile.
      const next = p.data.reasons.find((r) => r !== slope && r.label.trim().toLowerCase() !== "soil");
      const assumed = /typical|assumed/i.test(rest);
      const modelled = !assumed && /elevation (?:model|map)/i.test(rest);
      const resolution = /\b(\d+(?:\.\d+)?)\s?m\b[^,;]*\belevation\b/i.exec(rest)?.[1];
      return {
        value: figure,
        unit: assumed ? "assumed slope" : /average/i.test(rest) ? "average slope" : "slope",
        detail: modelled
          ? resolution
            ? `From a ${resolution} m elevation map`
            : "From an elevation map"
          : assumed
            ? "A typical value: no elevation reading here"
            : next
              ? `${next.label}: ${next.value}`
              : null,
      };
    }
    default:
      return null;
  }
}

const RANK: Record<RiskLevel, number> = { high: 0, medium: 1, low: 2 };
const rankOf = (level: RiskLevel | null) => (level ? RANK[level] : 3);

/**
 * Up to `max` key figures. When more than `max` findings have one, the lowest-risk ones are dropped
 * (the later one in story order first); what is left is shown in the story's own order.
 */
export function keyFigures(field: LoadedField, max = 4): KeyFigure[] {
  const seen = new Set<FindingId>();
  const all: KeyFigure[] = [];
  for (const finding of findingsOf(field)) {
    if (seen.has(finding.id) || !FINDING_ORDER.includes(finding.id)) continue;
    seen.add(finding.id);
    const reading = readingOf(finding);
    if (!reading) continue;
    all.push({ id: finding.id, label: FINDING_NAME[finding.id], ...reading, level: isLevel(finding.level) ? finding.level : null });
  }
  const order = (f: KeyFigure) => FINDING_ORDER.indexOf(f.id);
  const kept = [...all].sort((a, b) => rankOf(a.level) - rankOf(b.level) || order(a) - order(b)).slice(0, max);
  return kept.sort((a, b) => order(a) - order(b));
}
