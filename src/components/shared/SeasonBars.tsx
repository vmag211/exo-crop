// Two-year season bars: Exo Crop's signature visual. One bar, 24 months, each crop in its fixed
// colour, bare soil hatched, month ticks below. Drawn to scale from layoutSeasons().
// Server-safe (no hooks). Always shown with a caption saying the windows are typical.
//
// How it is drawn:
// - Every x position is a percentage of the same track width (segments, year lines, ticks), so a
//   segment edge, its tick and the year line always land on the same pixel. Half-month edges sit on
//   the short mid-month ticks.
// - Labels are chips (paper on a crop fill, cream on bare soil) so they pass 4.5:1 on every fill:
//   loam on the double-crop soybean and sorghum fills is only about 3.7:1 and white about 4:1, and
//   the cover-crop stripes would cut through bare text. Each segment offers its label from long to
//   short; CSS container-query units pick the longest one that fits, or none. A label never sits
//   across a year line (it moves to the longer side), and never gets cut mid-word.
// - A rotation longer than the bar is cut at the bar's end with a chevron; the note under the bar
//   says what comes next.
// - The caption always says "Typical planting and harvest windows"; seasonWindowsNote(region) says who
//   the windows follow (NC State Extension for the Piedmont, the primera and postrera rains for the dry
//   corridor, "not yet checked by a local extension service" for any other region).
// - Optional `risk`: a thin strip under the month ticks, one cell per month on the same grid, darker
//   where more years had a dry spell (see riskStrip.ts). A percentage runs on its own 0 to 100% scale,
//   like the bar charts beside it, so a 40% peak looks lighter than a 93% one. Hover titles and the
//   aria-label carry the numbers, so colour is never the only cue.

import type { CSSProperties } from "react";
import { CROP_STYLES, WHITE_TEXT_FILLS } from "@/components/shared/crops";
import {
  describeRange,
  formatDuration,
  labelOptions,
  layoutSeasons,
  monthPhrase,
  MONTH_INITIALS,
  MONTH_SHORT,
  yearOf,
  type Region,
  type SeasonLayout,
  type SeasonSegment,
} from "@/components/shared/seasons";

export type SeasonBarsProps = {
  /** Months this place's calendar sits from its region's base calendar (fieldInfo(field).seasonShift). */
  seasonShift?: number;
  sequence: readonly string[];
  region?: Region;
  /** Bar length in months. */
  months?: number;
  /** "md" for cards, "lg" for the rotation sheet, "sm" for compact rows (no labels inside). */
  size?: "sm" | "md" | "lg";
  /** Show "Year 1 / Year 2" above the bar. */
  yearLabels?: boolean;
  /** Also print the "typical windows" note under the bar (for pages that do not show SEASON_BARS_NOTE). */
  showNote?: boolean;
  /** Dry-spell risk by month (12 values, January to December), drawn as a strip under the month ticks. From drySpellRisk(). */
  risk?: { values: number[]; label: string; unit: string };
  className?: string;
};

/** The caption every season bar needs somewhere near it. */
export const SEASON_BARS_NOTE = "Typical planting and harvest windows for this area; your dates will vary.";

/**
 * One sentence on where a region's windows come from, to follow SEASON_BARS_NOTE. The Piedmont and the
 * dry corridor have hand-set windows with a stated basis; any other region has typical windows that no
 * local extension service has checked yet, and the sentence says so.
 */
export function seasonWindowsNote(region: Region): string {
  if (region === "piedmont") return "Windows follow NC State Extension Piedmont planting calendars.";
  if (region === "choluteca") return "Windows follow the primera and postrera rains of the dry corridor.";
  return "Typical windows, not yet checked by a local extension service for this region.";
}

const EPS = 1e-6;

// `tick` is the month-initial size: mono 12 px on the md and lg bars, 10 px on the label-free sm bar.
const SIZES = {
  sm: { bar: 24, font: 0, tick: 10, radius: 7 },
  md: { bar: 40, font: 12, tick: 12, radius: 9 },
  lg: { bar: 56, font: 13, tick: 12, radius: 11 },
} as const;

const LEFT_PAD = 6;
const YEAR_ROW = 18;
const YEAR_ROW_GAP = 4;
/** Tick heights: a year start is the tallest, a month start next, a mid-month tick the shortest. Each is dark enough (about 3:1 or better on white) to read half-month edges at 320 px. */
const TICK_AREA = 9;
const MONTH_TICK = 7;
const HALF_TICK = 5;
/** Height of the optional dry-spell risk strip. */
const RISK_ROW = 10;

/** A token at some opacity, as a CSS colour (no literals: tokens only). */
const mix = (token: string, pct: number) => `color-mix(in srgb, var(--color-${token}) ${pct}%, transparent)`;
const MONTH_LONG = [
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
const SEPARATOR = mix("loam", 30);
const OUTLINE = mix("loam", 28);

/** Sentence for screen readers and for captions: "Corn, mid Apr to mid Sep of year 1; bare soil, ...". */
export function describeSeasons(layout: SeasonLayout): string {
  const cut = layout.continues.length > 0;
  return layout.segments
    .map((s) => {
      // A stand that fills every month has no dates to give.
      if (s.yearRound) return `${s.label}, all year`;
      // Crops and bare spells both: the bar's edge may cut either one short.
      const startedEarlier = s.fullStart !== undefined && s.fullStart < -EPS;
      const carriesOn = cut && s.fullEnd !== undefined && s.fullEnd > layout.months + EPS;
      const extra = [startedEarlier ? "started earlier" : "", carriesOn ? "carries on after the bar" : ""]
        .filter(Boolean)
        .join(", ");
      return `${s.label}, ${describeRange(s.start, s.end)}${extra ? ` (${extra})` : ""}`;
    })
    .join("; ");
}

const lower = (s: string) => s.toLowerCase();
const upperFirst = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const isYearLine = (t: number) => Math.abs(t / 12 - Math.round(t / 12)) < EPS;

/**
 * What the bar does not show, when the rotation is longer than the bar:
 * "This rotation takes 3 years before it repeats, so the bar shows the first 2 years. Year 3: wheat
 * carries on to mid Jun, double-crop soybean mid Jun to mid Nov. Then it starts again with soybean."
 * Null when the bar already shows a whole turn.
 */
export function describeContinuation(layout: SeasonLayout): string | null {
  const { continues, months, cycleMonths, restartsWith } = layout;
  if (continues.length === 0) return null;

  const turn = cycleMonths / 12;
  const shown = months % 12 === 0 ? (months === 12 ? "the first year" : `the first ${months / 12} years`) : `the first ${months} months`;
  const intro = `This rotation takes ${turn} ${turn === 1 ? "year" : "years"} before it repeats, so the bar shows ${shown}.`;

  type Clause = { year: number | null; text: string };
  const clauses: Clause[] = continues.map((s, i) => {
    // The first stretch after the bar carries on from the bar's last one when it began inside the bar.
    const carry = i === 0 && (s.fullStart ?? s.start) < months - EPS;
    const label = lower(s.label);
    const ys = yearOf(s.start);
    const ye = yearOf(s.end, "end");
    const endsOnYearLine = isYearLine(s.end);
    const long = s.end - s.start >= 12 - EPS;
    if (carry) {
      const to = endsOnYearLine && long ? `through year ${ye}` : `to ${monthPhrase(s.end, "end")}${long ? ` of year ${ye}` : ""}`;
      return { year: long ? null : ye, text: `${label} carries on ${to}` };
    }
    if (ys === ye && !long) return { year: ye, text: `${label} ${monthPhrase(s.start)} to ${monthPhrase(s.end, "end")}` };
    const to = endsOnYearLine ? `through year ${ye}` : `to ${monthPhrase(s.end, "end")} of year ${ye}`;
    return { year: null, text: `${label} from ${monthPhrase(s.start)} of year ${ys} ${to}` };
  });

  // Group neighbouring clauses of the same year under "Year N:".
  const pieces: string[] = [];
  for (let i = 0; i < clauses.length; ) {
    const c = clauses[i];
    if (c.year === null) {
      pieces.push(upperFirst(c.text));
      i++;
      continue;
    }
    const group = [c.text];
    let j = i + 1;
    while (j < clauses.length && clauses[j].year === c.year) group.push(clauses[j++].text);
    pieces.push(`Year ${c.year}: ${group.join(", ")}`);
    i = j;
  }

  const again = restartsWith ? ` Then it starts again with ${lower(restartsWith)}.` : "";
  return `${intro} ${pieces.join(". ")}.${again}`;
}

/** Rough text width in px for the label fit. Slightly generous, so a label never touches the edge. */
function textPx(text: string, font: number): number {
  let em = 0;
  for (const ch of text) {
    if (ch === " " || "ijl.,'!|".includes(ch)) em += 0.27;
    else if ("ftr()-–/".includes(ch)) em += 0.38;
    else if ("mwMW".includes(ch)) em += 0.86;
    else if (ch >= "A" && ch <= "Z") em += 0.66;
    else em += 0.56;
  }
  return Math.ceil(em * font * 1.06) + 1;
}

/** The longest stretch of a segment that does not cross a year line: where its label goes. */
function labelBand(s: SeasonSegment): { from: number; to: number } {
  const cuts: number[] = [];
  for (let y = Math.floor(s.start / 12 + EPS) + 1; y * 12 < s.end - EPS; y++) cuts.push(y * 12);
  cuts.push(s.end);
  let best = { from: s.start, to: cuts[0] };
  let from = s.start;
  for (const to of cuts) {
    if (to - from > best.to - best.from + EPS) best = { from, to };
    from = to;
  }
  return best;
}

const chipColors = (kind: SeasonSegment["kind"]) =>
  kind === "bare"
    ? { background: "var(--color-cream)", color: "var(--color-loam-2)" }
    : { background: mix("paper", 94), color: "var(--color-loam)" };

/** "Corn: mid Apr to mid Sep (5 months)". Uses the real dates when the bar edge cuts the crop or the bare spell. */
function segmentTitle(s: SeasonSegment): string {
  if (s.yearRound) return `${s.label}: all year (perennial stand)`;
  const a = s.fullStart ?? s.start;
  const b = s.fullEnd ?? s.end;
  return `${s.label}: ${monthPhrase(a)} to ${monthPhrase(b, "end")} (${formatDuration(b - a)})`;
}

function SegmentLabel({ seg, months, font, reserve }: { seg: SeasonSegment; months: number; font: number; reserve: number }) {
  const options = labelOptions(seg);
  const band = labelBand(seg);
  const span = seg.end - seg.start;
  const bandCq = (((band.to - band.from) / months) * 100).toFixed(4);
  const chip = chipColors(seg.kind);
  // A label needs: left inset + its text + the chip's padding (1em) + a gap before the segment edge.
  const needs = options.map((t) => LEFT_PAD + reserve + font + textPx(t, font));
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 flex items-center overflow-hidden"
      style={{
        left: `${(((band.from - seg.start) / span) * 100).toFixed(4)}%`,
        width: `${(((band.to - band.from) / span) * 100).toFixed(4)}%`,
        paddingLeft: LEFT_PAD,
        fontSize: font,
      }}
    >
      {options.map((text, i) => {
        // Visible (font-size > 0) only while this option fits and the next longer one does not.
        const fits = `clamp(0px, calc((${bandCq} * 1cqw - ${needs[i]}px) * 1000), ${font}px)`;
        const tooLongFor = i === 0 ? null : `clamp(0px, calc((${needs[i - 1]}px - ${bandCq} * 1cqw) * 1000), ${font}px)`;
        const style: CSSProperties = {
          fontSize: tooLongFor ? `min(${fits}, ${tooLongFor})` : fits,
          lineHeight: 1.45,
          padding: "0 0.5em",
          borderRadius: "0.35em",
          ...chip,
        };
        return (
          <span key={text} className="whitespace-nowrap font-medium" style={style}>
            {text}
          </span>
        );
      })}
    </span>
  );
}

/** The risk strip: `bar` cells (the twelve values repeat each year) on the bar's percentage grid. */
function RiskStrip({
  risk,
  bar,
  yearLines,
}: {
  risk: { values: number[]; label: string; unit: string };
  bar: number;
  yearLines: number[];
}) {
  const { values, label, unit } = risk;
  if (values.length !== 12 || !values.every((v) => Number.isFinite(v))) return null;
  const max = Math.max(...values);
  const peak = values.indexOf(max);
  const cells = Math.ceil(bar - EPS);
  const pct = (t: number) => `${((t / bar) * 100).toFixed(4)}%`;
  // "% of years" is a share of 100, so it prints with no space before the % ("93% of years") and
  // its darkness is the value itself. Any other unit is scaled to the field's own peak.
  const percent = unit.trim().startsWith("%");
  const withUnit = (v: number) => (percent ? `${v}${unit.trim()}` : `${v} ${unit}`);
  const description = `${label}, by month (${unit}), the same in each year. Highest in ${MONTH_LONG[peak]}: ${withUnit(max)}.`;

  return (
    <div className="mt-0.5">
      <div
        role="img"
        aria-label={description}
        className="relative overflow-hidden"
        style={{ height: RISK_ROW, borderRadius: 3, background: mix("loam", 7) }}
      >
        {Array.from({ length: cells }, (_, m) => {
          const value = values[m % 12];
          const strength = percent ? Math.min(100, Math.max(0, value)) : max > 0 ? (value / max) * 100 : 0;
          return (
            <span
              key={m}
              title={`${MONTH_SHORT[m % 12]}: ${withUnit(value)}`}
              className="absolute inset-y-0 block"
              style={{
                left: pct(m),
                width: pct(Math.min(1, bar - m)),
                // A 1 px gap between months (the fill stops at the padding edge), none after the last cell.
                borderRight: m === cells - 1 ? undefined : "1px solid transparent",
                backgroundClip: "padding-box",
                backgroundColor: mix("clay", Number(strength.toFixed(2))),
              }}
            />
          );
        })}
        {yearLines.map((t) => (
          <i key={t} className="pointer-events-none absolute inset-y-0 block w-px" style={{ left: pct(t), background: mix("loam", 70) }} />
        ))}
      </div>
      <p aria-hidden="true" className="mt-1 text-caption text-muted">
        {label}: darker means more years{percent ? ", on a scale of 0 to 100%" : ""}
        {max > 0 ? (
          <>
            ; the most in {MONTH_LONG[peak]}, <span className="figure text-loam-2">{withUnit(max)}</span>
          </>
        ) : null}
        .
      </p>
    </div>
  );
}

function barWord(months: number): string {
  if (months === 12) return "One-year";
  if (months === 24) return "Two-year";
  if (months === 36) return "Three-year";
  return `${months}-month`;
}

export function SeasonBars({
  sequence,
  region = "piedmont",
  months = 24,
  size = "md",
  yearLabels = true,
  showNote = false,
  risk,
  seasonShift = 0,
  className = "",
}: SeasonBarsProps) {
  const layout = layoutSeasons(sequence, region, months, seasonShift);
  const bar = layout.months;
  const cfg = SIZES[size];
  const years = Math.ceil(bar / 12);
  const pct = (t: number) => `${((t / bar) * 100).toFixed(4)}%`;
  const truncated = layout.continues.length > 0;
  const continuation = describeContinuation(layout);
  const yearLines = Array.from({ length: years - 1 }, (_, y) => (y + 1) * 12).filter((t) => t < bar - EPS);
  const barTop = yearLabels ? YEAR_ROW + YEAR_ROW_GAP : 0;
  const lineTop = yearLabels ? 3 : -4;
  const unknownNote = layout.unknown.length > 0 ? `Not drawn: ${layout.unknown.join(", ")} (no typical planting window on file).` : null;

  const label = [
    `${barWord(bar)} season bar. ${describeSeasons(layout)}.`,
    continuation,
    unknownNote,
    SEASON_BARS_NOTE,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <figure className={`m-0 ${className}`}>
      <div className="relative">
        {yearLabels ? (
          <div
            aria-hidden="true"
            className="relative font-mono text-[12px] font-medium tracking-[0.02em] text-loam-2"
            style={{ height: YEAR_ROW, lineHeight: `${YEAR_ROW}px`, marginBottom: YEAR_ROW_GAP }}
          >
            {Array.from({ length: years }, (_, y) => (
              <span key={y} className="absolute top-0 whitespace-nowrap" style={{ left: pct(y * 12), paddingLeft: LEFT_PAD }}>
                Year {y + 1}
              </span>
            ))}
          </div>
        ) : null}

        <div
          role="img"
          aria-label={label}
          className="relative w-full overflow-hidden"
          style={{ height: cfg.bar, borderRadius: cfg.radius, containerType: "inline-size" }}
        >
          {layout.segments.map((s, i) => {
            const span = s.end - s.start;
            const isLast = i === layout.segments.length - 1;
            const showChevron = truncated && isLast;
            const style = CROP_STYLES[s.kind];
            const widthCq = ((span / bar) * 100).toFixed(4);
            return (
              <div
                key={i}
                title={segmentTitle(s)}
                className={`absolute inset-y-0 ${style.fillClass}`}
                style={{
                  left: pct(s.start),
                  width: pct(span),
                  color: WHITE_TEXT_FILLS.has(s.kind) ? "var(--color-paper)" : "var(--color-loam)",
                  boxShadow: s.start < EPS ? undefined : `inset 1px 0 0 ${SEPARATOR}`,
                }}
              >
                {cfg.font > 0 ? <SegmentLabel seg={s} months={bar} font={cfg.font} reserve={showChevron ? 18 : 4} /> : null}
                {showChevron ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-1/2 flex -translate-y-1/2 justify-end overflow-hidden"
                    style={{
                      right: 5,
                      height: 14,
                      width: `clamp(0px, calc((${widthCq} * 1cqw - 20px) * 1000), 8px)`,
                    }}
                  >
                    <svg width="8" height="14" viewBox="0 0 8 14" fill="none" className="shrink-0">
                      <path d="M1.5 1.5 6.5 7l-5 5.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                ) : null}
              </div>
            );
          })}
          {/* Outline drawn over the fills, so the bar has crisp edges on any background. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ borderRadius: cfg.radius, boxShadow: `inset 0 0 0 1px ${OUTLINE}` }}
          />
        </div>

        {/* Month ticks: a tall one at each month start, a short one mid-month, so half-month edges can be read. */}
        <div aria-hidden="true" className="relative" style={{ height: TICK_AREA + 3 + cfg.tick + 4 }}>
          {Array.from({ length: bar + 1 }, (_, m) => {
            const major = m % 12 === 0;
            return (
              <i
                key={`t${m}`}
                className="absolute top-0 block w-px"
                style={{
                  ...(m === bar ? { right: 0 } : { left: pct(m) }),
                  height: major ? TICK_AREA : MONTH_TICK,
                  background: major ? mix("loam", 65) : mix("loam", 60),
                }}
              />
            );
          })}
          {Array.from({ length: bar }, (_, m) => (
            <i
              key={`h${m}`}
              className="absolute top-0 block w-px"
              style={{ left: pct(m + 0.5), height: HALF_TICK, background: mix("loam", 50) }}
            />
          ))}
          {Array.from({ length: bar }, (_, m) => (
            <span
              key={`l${m}`}
              className="absolute text-center font-mono font-normal leading-none text-muted"
              style={{ left: pct(m), width: pct(1), top: TICK_AREA + 3, fontSize: cfg.tick }}
            >
              {MONTH_INITIALS[m % 12]}
            </span>
          ))}
        </div>

        {risk ? <RiskStrip risk={risk} bar={bar} yearLines={yearLines} /> : null}

        {/* Year lines: one hairline from the year label down through the ticks. */}
        {yearLines.map((t) => (
          <span
            key={t}
            aria-hidden="true"
            className="pointer-events-none absolute block w-px"
            style={{
              left: pct(t),
              top: lineTop,
              height: barTop + cfg.bar + TICK_AREA - lineTop,
              background: mix("loam", 70),
            }}
          />
        ))}
      </div>

      {/* The caption is aria-hidden: the bar's aria-label already carries all of it, so a screen reader reads it once. */}
      {showNote || continuation || unknownNote ? (
        <figcaption aria-hidden="true" className="mt-2 space-y-1 text-caption text-muted">
          {showNote ? (
            <p>
              {SEASON_BARS_NOTE} {seasonWindowsNote(region)}
            </p>
          ) : null}
          {continuation ? <p>{continuation}</p> : null}
          {unknownNote ? <p>{unknownNote}</p> : null}
        </figcaption>
      ) : null}
    </figure>
  );
}
