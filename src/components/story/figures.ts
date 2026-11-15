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
  /** What the number counts, in the data's own unit: "months bare", "mm per decade", "of years". */
  unit: string;
  /** One line of context, from the same data: "Dec to Apr", "Dry spells 2011–2025, highest in Feb". */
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
  return `${at.length} months, including ${months[at[0]]}`;
}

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
      return {
        value: formatSigned(amount, decimalsOf(amount, 2)),
        unit: `${unit.startsWith("%") ? "percentage points" : unit} per decade`,
        detail: `${metric}, ${points[0].year} to ${points[points.length - 1].year}`,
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
      const peak = Math.max(...chosen.values);
      const at = chosen.values.flatMap((v, i) => (v === peak ? [i] : []));
      const shown = withPercent(peak, unit);
      return {
        ...shown,
        detail: peak > 0 ? `${chosen.label}, highest in ${monthsPhrase(at, months)}` : `${chosen.label}, none in any month`,
      };
    }
    case "level": {
      const p = parseLevel(data);
      if (!p.ok) return null;
      // Slope is the one reason that is a plain number; the others are sentences.
      const slope = p.data.reasons.find((r) => r.label.trim().toLowerCase() === "slope");
      if (!slope) return null;
      const { figure, rest } = splitFigure(slope.value);
      if (!figure) return null;
      const other = p.data.reasons.find((r) => r !== slope);
      return {
        value: figure,
        unit: `${rest.trim()} slope`.trim(),
        detail: other ? `${other.label}: ${other.value}` : null,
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
