"use client";

// Two ranked rotations side by side, aligned row by row: name, fit, two-year season bars on one
// calendar, bare months, the seven scores, then what you gain, what we don't know and what to
// check locally. Two columns with a hairline divider. The better side of every row is tinted
// teal-soft and carries a tick and the difference in words ("12 points better on erosion"); ties
// say "Same". The darker cap on a score bar is the lead itself, drawn to scale.
//
// A self-contained Card: CompareView can place it inline or inside a dialog. It moves focus to
// its heading when it opens, closes on Escape, and hands focus back to whatever opened it.
// Every number comes from the two RankedStrategy objects passed in (see two/diff.ts).

import Link from "next/link";
import { useEffect, useId, useRef, type ReactNode } from "react";

import { Button, buttonClass } from "@/components/shared/Button";
import { CARD_CLASS } from "@/components/shared/Card";
import { CropLegend } from "@/components/shared/CropSwatch";
import type { CropKind } from "@/components/shared/crops";
import { Icon } from "@/components/shared/Icon";
import { rotationHref } from "@/components/shared/nav";
import { RotationName } from "@/components/shared/RotationName";
import { isBaseline, scenarioFromParam } from "@/components/shared/scenarios";
import { SEASON_BARS_NOTE, SeasonBars, seasonWindowsNote } from "@/components/shared/SeasonBars";
import type { Region } from "@/components/shared/seasons";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { EmptyState } from "@/components/shared/States";
import type { RankedStrategy } from "@/lib/ranking";

import {
  bareMonths,
  CLOSE_CALL_POINTS,
  countWord,
  evidenceSources,
  fitAdjustments,
  higherIsBetter,
  lowerIsBetter,
  scoreRows,
  summarize,
  textList,
  toScore,
  type Adjustment,
  type BareMonths,
  type Gap,
  type Side,
  type Summary,
} from "./two/diff";
import { BareCell, FitCell, RowLabel, ScoreAxis, ScoreCell, SideChip, Tag, WordsList, type WordsKind } from "./two/parts";

/** Two ranked rotations side by side with the differences highlighted. */
export type CompareTwoProps = {
  a: RankedStrategy;
  b: RankedStrategy;
  fieldId: string;
  region?: Region;
  /** Active scenario key, carried on links. */
  scenario?: string | null;
  onClose: () => void;
};

// Table cells. The label column is fixed; the two rotation columns share the rest equally.
const LINE = "border-t border-line";
const TH = `${LINE} pl-7 pr-4 text-left align-top font-normal`;
// A and B have the same content width (1 px border + 19 px = 20 px left, 28 px right on both), so a
// bar of the same value is the same length in both columns.
const TD_A = `${LINE} pl-5 pr-7 align-top`;
const TD_B = `${LINE} border-l border-line pl-[19px] pr-7 align-top`;
const TD_BOTH = `${LINE} pl-5 pr-7 align-top`;
const BAND = "bg-cream/70";
/** The better side of a row: the difference is highlighted in teal-soft. */
const LEAD = "bg-teal-soft/60";

/** Which side a row highlights: the better one, once the gap is more than a close call (or a tie). */
function leadSide(gap: Gap, minPoints = 0): Side | null {
  return (gap.better === "a" || gap.better === "b") && gap.by >= minPoints && gap.by > 0 ? gap.better : null;
}
const tint = (lead: Side | null, side: Side) => (lead === side ? LEAD : "");

const ENTER =
  "transition-[opacity,translate] duration-200 ease-out starting:opacity-0 motion-safe:starting:translate-y-2";

const TEXT_INPUT_TYPES = new Set(["text", "search", "email", "url", "tel", "number", "password"]);

/** True when the element lets the grower type, where Escape already means something else. */
function isTextEntry(element: HTMLElement): boolean {
  const field = element.closest("input, textarea, select, [contenteditable]");
  if (!field) return false;
  if (field instanceof HTMLInputElement) return TEXT_INPUT_TYPES.has(field.type);
  if (field instanceof HTMLElement && field.hasAttribute("contenteditable")) return field.getAttribute("contenteditable") !== "false";
  return true;
}

/** How a rotation is named inside the summary sentence. */
function spokenName(strategy: RankedStrategy, startsSentence: boolean): ReactNode {
  if (strategy.isCurrent) return startsSentence ? "What you grow now" : "what you grow now";
  return <RotationName name={strategy.name} />;
}

function SummaryLine({ summary, a, b }: { summary: Summary; a: RankedStrategy; b: RankedStrategy }) {
  const className = "mt-2.5 max-w-[34em] text-[18px] leading-[1.5] tracking-[-0.01em] text-loam";
  if (summary.kind === "none") {
    return (
      <p className={className}>
        There are not enough scores in the data to say which of these two rotations is stronger.
      </p>
    );
  }
  if (summary.kind === "same") {
    return (
      <p className={className}>
        These two rotations score the same on {summary.compared === 1 ? "the one score" : `all ${countWord(summary.compared)} scores`}{" "}
        we can compare.
      </p>
    );
  }
  const of = (side: Side) => (side === "a" ? a : b);
  const [first, second] = summary.clauses;
  return (
    <p className={className}>
      <SideChip side={first.side} className="mr-1.5 align-[-0.2em]" />
      <strong className="font-semibold">{spokenName(of(first.side), true)}</strong> {first.text};{" "}
      <SideChip side={second.side} className="mr-1.5 align-[-0.2em]" />
      <strong className="font-semibold">{spokenName(of(second.side), false)}</strong> {second.text}.
    </p>
  );
}

function Identity({ side, strategy }: { side: Side; strategy: RankedStrategy }) {
  return (
    <>
      <span className="flex min-h-6 flex-wrap items-center gap-1.5">
        <SideChip side={side} />
        {strategy.isCurrent ? <Tag tone="current">Your current rotation</Tag> : null}
        {strategy.isBestFit ? <Tag tone="best">Best fit for you</Tag> : null}
      </span>
      <span className="mt-2.5 block text-balance font-display text-h4 text-loam">
        <RotationName name={strategy.name} />
      </span>
      {typeof strategy.summary === "string" && strategy.summary ? (
        <span className="mt-1.5 block text-[15px] font-normal leading-snug text-loam-2">{strategy.summary}</span>
      ) : null}
    </>
  );
}

/** Limit penalties and bonuses already inside the fit, so the number is never a surprise. */
function FitNotes({ adjustments }: { adjustments: readonly Adjustment[] }) {
  if (adjustments.length === 0) return null;
  return (
    <ul role="list" className="mt-2.5 space-y-1 text-[14px] leading-snug text-loam-2">
      {adjustments.map((adj, i) => (
        <li key={i}>
          Fit includes{" "}
          <span className="figure text-loam">
            {adj.points > 0 ? "+" : "−"}
            {Math.abs(adj.points)}
          </span>{" "}
          {Math.abs(adj.points) === 1 ? "point" : "points"}: {adj.reason.replace(/\.$/, "")}.
        </li>
      ))}
    </ul>
  );
}

function SeasonRow({ side, name, info, region, yearLabels }: { side: Side; name: string; info: BareMonths; region: Region; yearLabels: boolean }) {
  return (
    <div>
      <p className="mb-1.5 flex items-center gap-2 text-small leading-snug text-loam">
        <SideChip side={side} />
        <span className="min-w-0 truncate font-medium" title={name}>
          {name}
        </span>
      </p>
      {info.sequence.length > 0 ? (
        <SeasonBars sequence={info.sequence} region={region} size="md" yearLabels={yearLabels} />
      ) : (
        <EmptyState>No crops are listed for this rotation, so there is no season bar to draw.</EmptyState>
      )}
    </div>
  );
}

/** Years in one full turn of the rotation when it is longer than the two years the bar shows, else 0. */
function longCycleYears(info: BareMonths): number {
  return info.layout.cycleMonths > 24 ? Math.round(info.layout.cycleMonths / 12) : 0;
}

/**
 * The note under the season bars. It says where the bare months come from, so they are never read
 * as a measurement: an average over the whole rotation, counted from typical planting windows. It
 * points to Field story for what satellites saw, and says whose calendars the windows follow: NC State
 * Extension for the Piedmont, the primera and postrera rains for the dry corridor, and for any other
 * region that no local extension service has checked them yet.
 */
function bareSoilNote(nameA: string, a: BareMonths, nameB: string, b: BareMonths, region: Region): string {
  const parts = [
    SEASON_BARS_NOTE,
    "The bare months below are an average over the whole rotation, counted from typical planting windows, not measured on your field.",
  ];
  const yearsA = longCycleYears(a);
  const yearsB = longCycleYears(b);
  if (yearsA > 0 && yearsB > 0) {
    parts.push(
      `The bars show the first two years; ${nameA} repeats every ${yearsA} years and ${nameB} every ${yearsB} years, so each average covers all of its years.`,
    );
  } else if (yearsA > 0 || yearsB > 0) {
    const [name, years] = yearsA > 0 ? [nameA, yearsA] : [nameB, yearsB];
    parts.push(`The bar shows the first two years; ${name} repeats every ${years} years, so its average covers all ${years}.`);
  }
  parts.push(seasonWindowsNote(region));
  parts.push("Field story shows the months satellites saw bare.");
  return parts.join(" ");
}

const WORD_ROWS: { kind: WordsKind; title: string; sub?: string; tint: string }[] = [
  { kind: "gain", title: "What you gain", tint: "" },
  { kind: "gap", title: "What we don't know", tint: "" },
  { kind: "check", title: "What to check locally", sub: "With your extension agent", tint: "bg-clay/6" },
];

export function CompareTwo({ a, b, fieldId, region = "piedmont", scenario = null, onClose }: CompareTwoProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  // Opening: remember what had focus, move focus to the heading and bring the panel into view.
  // Closing: hand focus back to the opener, unless the grower has already moved on elsewhere.
  useEffect(() => {
    const panel = panelRef.current;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body && !panel?.contains(active)) {
      openerRef.current = active;
    }
    headingRef.current?.focus({ preventScroll: true });
    if (panel) {
      const top = panel.getBoundingClientRect().top;
      if (top < 72 || top > window.innerHeight * 0.6) {
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        panel.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
      }
    }
    return () => {
      const opener = openerRef.current;
      const now = document.activeElement;
      const focusIsFree = !now || now === document.body || !!panel?.contains(now);
      if (opener && opener.isConnected && focusIsFree) opener.focus();
    };
  }, []);

  // Escape closes, unless another control has already handled the key or the grower is typing
  // in a text field outside this panel (switches and chips ignore Escape, so it can close from them).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
      const target = event.target;
      if (target instanceof HTMLElement && !panelRef.current?.contains(target) && isTextEntry(target)) return;
      onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const closeButton = (
    <Button variant="secondary" size="sm" onClick={onClose} className="shrink-0 pl-3.5">
      <Icon name="close" size={16} />
      Close comparison
    </Button>
  );

  if (a.id === b.id) {
    return (
      <section ref={panelRef} aria-labelledby={titleId} className={`${CARD_CLASS} scroll-mt-36 p-5 sm:p-7 lg:scroll-mt-24 ${ENTER}`}>
        <div className="flex items-start justify-between gap-4 sm:gap-8">
          <h2 id={titleId} ref={headingRef} tabIndex={-1} className="w-fit text-h3">
            Two rotations, side by side
          </h2>
          {closeButton}
        </div>
        <EmptyState title="Pick two different rotations" className="mt-5">
          The same rotation was chosen twice, so there is nothing to compare. Close this and pick a second one from
          the list.
        </EmptyState>
      </section>
    );
  }

  const rows = scoreRows(a.effectiveScores, b.effectiveScores);
  const summary = summarize(rows);

  const fitA = toScore(a.fit);
  const fitB = toScore(b.fit);
  const fitGap = higherIsBetter(fitA, fitB);
  // A fit gap under CLOSE_CALL_POINTS is a close call: no side is highlighted (see FitCell).
  const fitLead = leadSide(fitGap, CLOSE_CALL_POINTS);

  const bareA = bareMonths(a.sequence, region);
  const bareB = bareMonths(b.sequence, region);
  const bareGap = lowerIsBetter(bareA.months, bareB.months);
  const bareLead = leadSide(bareGap);
  const kinds: CropKind[] = [...bareA.layout.segments, ...bareB.layout.segments].map((s) => s.kind);

  const words: Record<WordsKind, [string[], string[]]> = {
    gain: [textList(a.benefits), textList(b.benefits)],
    gap: [textList(a.gaps), textList(b.gaps)],
    check: [textList(a.checkLocally), textList(b.checkLocally)],
  };

  const bareNote = bareSoilNote(a.name, bareA, b.name, bareB, region);

  const future = scenarioFromParam(scenario);
  const sources = [...evidenceSources(a.evidence), ...evidenceSources(b.evidence)];

  return (
    <section ref={panelRef} aria-labelledby={titleId} className={`${CARD_CLASS} scroll-mt-36 lg:scroll-mt-24 ${ENTER}`}>
      <header className="flex items-start justify-between gap-4 px-4 pb-6 pt-5 sm:gap-8 sm:px-7 sm:pt-6">
        <div className="min-w-0">
          <h2 id={titleId} ref={headingRef} tabIndex={-1} className="w-fit text-h3">
            Two rotations, side by side
          </h2>
          <SummaryLine summary={summary} a={a} b={b} />
          {!isBaseline(future) && future.showing && future.detail ? (
            <p className="mt-3 inline-flex min-h-7 items-center gap-2 rounded-full bg-teal-soft py-1 pl-2.5 pr-3.5 text-[14px] leading-snug text-loam">
              <Icon name="layers" size={16} className="text-teal" />
              {future.showing}: {future.detail}.
            </p>
          ) : null}
        </div>
        {closeButton}
      </header>

      {/* The table keeps its columns on a phone and scrolls sideways inside the card. */}
      <div className="relative overflow-x-auto scroll-fade-x">
      <table className="w-full min-w-[40rem] table-fixed border-separate border-spacing-0 text-left">
        <caption className="sr-only">
          <RotationName name={a.name} /> compared with <RotationName name={b.name} />, row by row. The better side of
          each row says by how much.
        </caption>
        <colgroup>
          <col className="w-[140px] sm:w-[188px]" />
          <col />
          <col />
        </colgroup>

        <thead>
          <tr>
            <td className={`${LINE} ${BAND}`} />
            <th scope="col" className={`${TD_A} ${BAND} py-5 text-left font-normal`}>
              <Identity side="a" strategy={a} />
            </th>
            <th scope="col" className={`${TD_B} ${BAND} py-5 text-left font-normal`}>
              <Identity side="b" strategy={b} />
            </th>
          </tr>
        </thead>

        <tbody>
          <tr>
            <th scope="row" className={`${TH} py-5`}>
              <RowLabel title="Fit for your priorities" sub="Out of 100" />
            </th>
            <td className={`${TD_A} ${tint(fitLead, "a")} py-5`}>
              <FitCell fit={fitA} gap={fitGap} side="a" />
              <FitNotes adjustments={fitAdjustments(a.adjustments)} />
            </td>
            <td className={`${TD_B} ${tint(fitLead, "b")} py-5`}>
              <FitCell fit={fitB} gap={fitGap} side="b" />
              <FitNotes adjustments={fitAdjustments(b.adjustments)} />
            </td>
          </tr>

          <tr>
            <th scope="row" className={`${TH} py-5`}>
              <RowLabel title="Two years on the field" sub="One calendar for both. Bare soil is hatched." />
            </th>
            <td colSpan={2} className={`${TD_BOTH} py-5`}>
              <div className="space-y-4">
                <SeasonRow side="a" name={a.name} info={bareA} region={region} yearLabels />
                <SeasonRow side="b" name={b.name} info={bareB} region={region} yearLabels={false} />
              </div>
              <CropLegend kinds={kinds} className="mt-4" />
              <p className="mt-2 max-w-[36em] text-[13px] leading-snug text-muted">
                <RotationName name={bareNote} />
              </p>
            </td>
          </tr>

          <tr>
            <th scope="row" className={`${TH} py-4`}>
              <RowLabel title="Bare soil" sub="From typical planting windows" />
            </th>
            <td className={`${TD_A} ${tint(bareLead, "a")} py-4`}>
              <BareCell info={bareA} gap={bareGap} side="a" />
            </td>
            <td className={`${TD_B} ${tint(bareLead, "b")} py-4`}>
              <BareCell info={bareB} gap={bareGap} side="b" />
            </td>
          </tr>
        </tbody>

        <tbody>
          <tr>
            <th scope="rowgroup" className={`${TH} ${BAND} py-2.5`}>
              <span className="block font-display text-[16px] font-semibold leading-snug tracking-[-0.01em] text-loam">Scores</span>
              <span className="block text-[13px] leading-snug text-muted">Higher is better</span>
            </th>
            <td className={`${TD_A} ${BAND} py-2.5 align-bottom`}>
              <ScoreAxis side="a" />
            </td>
            <td className={`${TD_B} ${BAND} py-2.5 align-bottom`}>
              <ScoreAxis side="b" />
            </td>
          </tr>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row" className={`${TH} py-3`}>
                <RowLabel title={row.label} sub={row.gloss} />
              </th>
              <td className={`${TD_A} ${tint(leadSide(row), "a")} py-3`}>
                <ScoreCell row={row} side="a" />
              </td>
              <td className={`${TD_B} ${tint(leadSide(row), "b")} py-3`}>
                <ScoreCell row={row} side="b" />
              </td>
            </tr>
          ))}
        </tbody>

        <tbody>
          {WORD_ROWS.map((wordRow) => (
            <tr key={wordRow.kind}>
              <th scope="row" className={`${TH} ${wordRow.tint} py-5`}>
                <RowLabel title={wordRow.title} sub={wordRow.sub} />
              </th>
              <td className={`${TD_A} ${wordRow.tint} py-5`}>
                <SideChip side="a" className="mb-2" />
                <WordsList items={words[wordRow.kind][0]} kind={wordRow.kind} />
              </td>
              <td className={`${TD_B} ${wordRow.tint} py-5`}>
                <SideChip side="b" className="mb-2" />
                <WordsList items={words[wordRow.kind][1]} kind={wordRow.kind} />
              </td>
            </tr>
          ))}
        </tbody>

        <tfoot>
          <tr>
            <td className={LINE} />
            {([a, b] as const).map((strategy, i) => (
              <td key={i === 0 ? "a" : "b"} className={`${i === 0 ? TD_A : TD_B} py-5`}>
                <Link
                  href={rotationHref(fieldId, strategy.id, scenario)}
                  aria-label={`See why: ${strategy.name}`}
                  className={buttonClass("primary", "md", "pr-[18px]")}
                >
                  See why
                  <Icon name="arrowRight" />
                </Link>
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
      </div>

      <footer className="flex flex-col items-start justify-between gap-4 border-t border-line px-4 py-5 sm:flex-row sm:items-end sm:gap-8 sm:px-7">
        <div className="max-w-[36em] space-y-1.5">
          <SourceCaption
            sources={sources}
            note={
              sources.length > 0
                ? "These are the datasets behind the evidence for these two rotations; See why lists each fact."
                : "No sources are listed for these two rotations in the data."
            }
          />
          <p className="text-caption text-muted">
            {region === "piedmont"
              ? "Income uses USDA NASS prices received in North Carolina (5-year marketing-year average) times yield. It is gross revenue, not profit."
              : "Market score uses North Carolina prices from USDA NASS: treat it as a rough guide here. It is gross revenue, not profit."}
          </p>
          <p className="text-caption text-muted">
            Advice only: you and your extension agent make the call. Satellites see kilometres, not your fence line:
            check locally.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={onClose} className="shrink-0">
          Close comparison
        </Button>
      </footer>
    </section>
  );
}
