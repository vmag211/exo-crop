// The key figures for the "At a glance" strip: one headline number per finding, read straight from
// the finding's own chart data (the same data the finding card draws). Nothing is computed that the
// card does not also show, and every figure keeps the unit the data states. A finding whose chart
// data cannot give a number simply has no figure, and the strip skips it.

import { bareRuns, monthDayText, parseDateRange, parseLevel, parseLine, parseMonthlyBars, parseMonths } from "@/components/story/charts/guards";
import { decimalsOf, formatNumber, formatSigned, splitFigure } from "@/components/story/charts/scale";
import { monthLong } from "@/components/shared/seasons";
import { FINDING_ORDER, findingName, findingsOf } from "@/components/story/story-data";
import type { LoadedField } from "@/lib/content";
import type { Locale } from "@/lib/i18n/locales";
import { makeT, type TFunction } from "@/lib/i18n/translate";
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
function withPercent(n: number, unit: string, locale: Locale): { value: string; unit: string } {
  const number = formatNumber(n, decimalsOf(n, 2), locale);
  return unit.startsWith("%") ? { value: `${number}%`, unit: unit.slice(1).trim() } : { value: number, unit };
}

function monthsPhrase(at: readonly number[], months: readonly string[], t: TFunction): string {
  if (at.length === 1) return months[at[0]];
  if (at.length === 2) return t("story.chart.twoMonths", { a: months[at[0]], b: months[at[1]] });
  // A run of months in a row ("May to Jul"); scattered ones are counted.
  if (at.every((m, i) => i === 0 || m === at[i - 1] + 1)) return t("story.range", { from: months[at[0]], to: months[at[at.length - 1]] });
  return t("story.chart.manyMonths", { count: at.length, first: months[at[0]] });
}

const FULL_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
/** The Spanish month names, for a headline the data layer has translated ("mayo a julio"). */
const FULL_MONTHS_ES = monthLong("es");

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The months (0 to 11) a headline names in its first sentence, matched on whole words against the
 * full name and the name the chart data uses ("May", "September"), in English and in Spanish.
 * "May to July" names June too. The later sentences talk about heat days, not about the month the
 * figure is for. "May" is matched with its capital only, so the verb "may" is never read as a month.
 */
function monthsNamedIn(headline: string, months: readonly string[]): number[] {
  const sentence = headline.split(/\.\s/)[0] ?? headline;
  const found = new Set<number>();
  for (let i = 0; i < 12; i++) {
    const names = [...new Set([FULL_MONTHS[i], months[i]])].map(escapeRegExp);
    if (new RegExp(`\\b(?:${names.join("|")})\\b`, i === 4 ? "" : "i").test(sentence)) found.add(i);
    if (new RegExp(`\\b${escapeRegExp(FULL_MONTHS_ES[i])}\\b`, "i").test(sentence)) found.add(i);
  }
  const addRun = (from: number, to: number) => {
    for (let i = from, n = 0; i !== to && n < 12; n++) {
      i = (i + 1) % 12;
      found.add(i);
    }
  };
  const alt = FULL_MONTHS.join("|");
  for (const run of sentence.matchAll(new RegExp(`\\b(${alt}) to (${alt})\\b`, "g"))) {
    addRun(FULL_MONTHS.findIndex((m) => m === run[1]), FULL_MONTHS.findIndex((m) => m === run[2]));
  }
  const altEs = FULL_MONTHS_ES.join("|");
  for (const run of sentence.matchAll(new RegExp(`\\b(${altEs}) (?:a|hasta) (${altEs})\\b`, "gi"))) {
    addRun(
      FULL_MONTHS_ES.findIndex((m) => m === run[1].toLowerCase()),
      FULL_MONTHS_ES.findIndex((m) => m === run[2].toLowerCase()),
    );
  }
  return [...found].sort((a, b) => a - b);
}

/** The unit a change is written in: "%" -> "percentage points", "in" -> "inches" ("inch" for exactly one), others as written. */
function unitWord(unit: string, amount: number, t: TFunction): string {
  if (unit.startsWith("%")) return t("story.fig.points");
  if (unit === "in") return t(Math.abs(amount) === 1 ? "story.fig.inch" : "story.fig.inches");
  return unit;
}

function readingOf(finding: Finding, locale: Locale): Reading | null {
  const chart = finding.chart;
  if (typeof chart !== "object" || chart === null) return null;
  const t = makeT(locale);
  const { kind, data } = chart;
  switch (kind) {
    case "months": {
      const p = parseMonths(data, locale);
      if (!p.ok) return null;
      // The data's month names are English; in another language the months are named from their position.
      const names = locale === "en" ? p.data.months : monthLong(locale);
      return {
        value: String(p.data.bareCount),
        unit: p.data.bareCount === 1 ? t("story.fig.monthBare") : t("story.fig.monthsBare"),
        detail: bareRuns(p.data.cover, names, locale) || null,
      };
    }
    case "dateRange": {
      const p = parseDateRange(data, locale);
      if (!p.ok || p.data.frostFreeDays === null) return null;
      const { lastSpringFrost: spring, firstFallFrost: fall, frostFreeDays, note } = p.data;
      return {
        value: formatNumber(frostFreeDays, 0, locale),
        unit: frostFreeDays === 1 ? t("story.fig.frostFreeDay") : t("story.fig.frostFreeDays"),
        detail:
          spring && fall
            ? t("story.fig.frostDates", { spring: monthDayText(spring.median, locale), fall: monthDayText(fall.median, locale) })
            : note,
      };
    }
    case "line": {
      const p = parseLine(data, locale);
      if (!p.ok || !p.data.trend) return null;
      const { metric, unit, points, trend } = p.data;
      const amount = trend.perDecade;
      const first = String(points[0].year);
      const last = String(points[points.length - 1].year);
      // When the card says the fitted rate cannot be told apart from year-to-year swings, the tile
      // must not set a bold signed rate beside it: it says so, and keeps the rate as a plain footnote.
      // (The patterns also cover the Spanish wording of the same headlines.)
      const headline = typeof finding.headline === "string" ? finding.headline : "";
      const unclear =
        trend.direction === "flat" ||
        /cannot be told apart|roughly steady|no clear trend|no se distingue|no se puede distinguir|sin tendencia clara|más o menos estable|prácticamente estable/i.test(headline);
      if (unclear) {
        const size = Math.abs(amount);
        // Written like the card's headline ("about 47 mm", "about 0.2 inches"): whole numbers from 10 up.
        const text = formatNumber(size, size >= 10 ? 0 : decimalsOf(size, 1), locale);
        return {
          value: t("story.fig.noClearTrend"),
          unit: t("story.fig.since", { year: first }),
          detail: t("story.fig.aboutPerDecade", {
            amount: text,
            unit: unitWord(unit, Number(text.replace(/,/g, "")), t),
            metric,
            first,
            last,
          }),
        };
      }
      return {
        value: formatSigned(amount, decimalsOf(amount, 2), locale),
        unit: t("story.fig.perDecade", { unit: unitWord(unit, amount, t) }),
        detail: t("story.fig.metricYears", { metric, first, last }),
      };
    }
    case "monthlyBars": {
      const p = parseMonthlyBars(data, locale);
      if (!p.ok) return null;
      const { unit, series } = p.data;
      // The data's month names are English; in Spanish the months are named from their position.
      const months = p.data.months;
      const monthNames = locale === "en" ? months : monthLong(locale);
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
      const shown = withPercent(peak, unit, locale);
      if (peak <= 0) return { ...shown, detail: t("story.fig.noneAnyMonth", { label: chosen.label }) };
      return {
        value: shown.value,
        unit: t("story.fig.unitIn", { unit: shown.unit, months: monthsPhrase(at, monthNames, t) }).trim(),
        detail: chosen.label,
      };
    }
    case "level": {
      const p = parseLevel(data, locale);
      if (!p.ok) return null;
      // Slope is the one reason that is a plain number; the others are sentences.
      const isLabel = (label: string, ...names: string[]) => names.includes(label.trim().toLowerCase());
      const slope = p.data.reasons.find((r) => isLabel(r.label, "slope", "pendiente"));
      if (!slope) return null;
      const { figure, rest } = splitFigure(slope.value);
      if (!figure) return null;
      // The soil is already in the field header's SOIL row, so it is never repeated in the tile.
      const next = p.data.reasons.find((r) => r !== slope && !isLabel(r.label, "soil", "suelo"));
      const assumed = /typical|assumed|típic|supuest|asumid/i.test(rest);
      const modelled = !assumed && /elevation (?:model|map)|modelo de elevaci|mapa de elevaci/i.test(rest);
      const resolution = /\b(\d+(?:\.\d+)?)\s?m\b[^,;]*\b(?:elevation|elevaci)/i.exec(rest)?.[1];
      return {
        value: figure,
        unit: assumed ? t("story.fig.assumedSlope") : /average|promedio/i.test(rest) ? t("story.fig.averageSlope") : t("story.fig.slope"),
        detail: modelled
          ? resolution
            ? t("story.fig.elevationMapRes", { resolution })
            : t("story.fig.elevationMap")
          : assumed
            ? t("story.fig.typicalValue")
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
export function keyFigures(field: LoadedField, max = 4, locale: Locale = "en"): KeyFigure[] {
  const seen = new Set<FindingId>();
  const all: KeyFigure[] = [];
  for (const finding of findingsOf(field)) {
    if (seen.has(finding.id) || !FINDING_ORDER.includes(finding.id)) continue;
    seen.add(finding.id);
    const reading = readingOf(finding, locale);
    if (!reading) continue;
    all.push({ id: finding.id, label: findingName(finding.id, locale), ...reading, level: isLevel(finding.level) ? finding.level : null });
  }
  const order = (f: KeyFigure) => FINDING_ORDER.indexOf(f.id);
  const kept = [...all].sort((a, b) => rankOf(a.level) - rankOf(b.level) || order(a) - order(b)).slice(0, max);
  return kept.sort((a, b) => order(a) - order(b));
}
