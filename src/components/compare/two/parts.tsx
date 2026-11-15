// Small presentational pieces of the two-rotation comparison: the A / B markers, the "better"
// mark, the score bar with its lead drawn as a darker cap, the bare-share bar and the word lists.
// No state and no hooks; all of it is rendered by CompareTwo (a client component).

import type { ReactNode } from "react";

import { Icon } from "@/components/shared/Icon";
import { EmptyState } from "@/components/shared/States";
import { scoreWord } from "@/components/shared/format";
import { useLocale, useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/translate";

import {
  CLOSE_CALL_POINTS,
  formatMonths,
  monthWord,
  pointsWord,
  type BareMonths,
  type Gap,
  type ScoreRow,
  type Side,
} from "./diff";

// --- markers ---------------------------------------------------------------------------------

/**
 * The letter that ties a rotation's column to its season bar and to the summary sentence.
 * A is filled and B is outlined, so the two differ by letter and by shape, not by colour.
 */
export function SideChip({ side, className = "" }: { side: Side; className?: string }) {
  const t = useT();
  const letter = side === "a" ? "A" : "B";
  return (
    <span
      className={`inline-flex size-[22px] shrink-0 items-center justify-center rounded-md font-display text-[13px] font-semibold leading-none ${
        side === "a" ? "bg-loam text-paper" : "border border-loam bg-paper text-loam"
      } ${className}`}
    >
      <span aria-hidden="true">{letter}</span>
      <span className="sr-only">{t("compare.two.side", { letter })}</span>
    </span>
  );
}

export function Tag({ tone, children }: { tone: "current" | "best"; children: ReactNode }) {
  return (
    <span
      className={`inline-flex h-6 items-center rounded-full px-2.5 text-[13px] font-medium leading-none ${
        tone === "best" ? "bg-teal text-paper" : "bg-teal-soft text-loam ring-1 ring-inset ring-sage"
      }`}
    >
      {children}
    </span>
  );
}

// Line glyphs in the Icon.tsx style: 24 grid, 1.6 stroke, round caps. Always beside words.
const GLYPHS = {
  equals: "M6 9.5h12M6 14.5h12",
  plus: "M12 6v12M6 12h12",
  question: "M9 9.2a3 3 0 1 1 4.7 2.5c-1 .7-1.7 1.3-1.7 2.5M12 17.6v.4",
  pin: "M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.5C5 14.9 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
} as const;

function Glyph({ name, className = "" }: { name: keyof typeof GLYPHS; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      <path d={GLYPHS[name]} />
    </svg>
  );
}

/** The calm emphasis on the better side of a row: a tick and the difference in words, on the teal-soft tint CompareTwo gives that cell. */
export function BetterMark({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full bg-paper pl-1.5 pr-2.5 text-base font-medium leading-none text-loam ring-1 ring-inset ring-sage">
      <Icon name="check" size={16} className="text-teal" />
      {children}
    </span>
  );
}

export function SameMark({ children }: { children?: ReactNode }) {
  const t = useT();
  return (
    <span className="inline-flex h-6 items-center gap-1 whitespace-nowrap text-base leading-none text-muted">
      <Glyph name="equals" />
      {children ?? t("compare.two.same")}
    </span>
  );
}

/**
 * The second line of a value cell: the difference on the better side, "Same" on a tie, and a
 * plain note when the other rotation has no number to compare with. The side that is behind
 * stays quiet: one statement per row.
 */
function Outcome({ gap, side, children }: { gap: Gap; side: Side; children: ReactNode }) {
  const t = useT();
  return (
    <div className="mt-1 flex h-6 items-center">
      {gap.better === side ? (
        <BetterMark>{children}</BetterMark>
      ) : gap.better === "same" ? (
        <SameMark />
      ) : gap.better === null ? (
        <span className="text-base leading-none text-muted">{t("compare.two.noCompare")}</span>
      ) : null}
    </div>
  );
}

// --- row labels ------------------------------------------------------------------------------

export function RowLabel({ title, sub }: { title: string; sub?: string }) {
  return (
    <>
      <span className="block text-base font-medium leading-snug text-loam">{title}</span>
      {sub ? <span className="mt-0.5 block text-[13px] font-normal leading-snug text-muted">{sub}</span> : null}
    </>
  );
}

// --- scores ----------------------------------------------------------------------------------

/** Width of the number-and-word block in front of every bar, so the bars share one left edge. */
const VALUE_BLOCK = "flex w-28 shrink-0 items-baseline gap-2";
const NUMBER = "figure w-[38px] text-right text-[20px] leading-none text-loam";

/**
 * A 0 to 100 bar. `lead` is how many points this side is ahead: that part is drawn as a darker
 * cap after a thin break, so its length is the difference itself. Ticks at 25, 50 and 75.
 */
function ScoreBar({ value, lead }: { value: number; lead: number }) {
  const shared = value - lead;
  // A Low score is clay, not green (the number and the word "Low" stay beside it).
  const low = scoreWord(value) === "Low";
  return (
    <span aria-hidden="true" className="relative block h-3 min-w-0 flex-1 overflow-hidden rounded-[3px] bg-paper ring-1 ring-inset ring-line">
      {[25, 50, 75].map((tick) => (
        <span key={tick} className="absolute inset-y-0 w-px bg-line" style={{ left: `${tick}%` }} />
      ))}
      <span
        className={`absolute inset-y-0 left-0 transition-[width] duration-200 ease-out ${low ? "bg-clay/55" : "bg-teal/55"}`}
        style={{ width: `${shared}%` }}
      />
      {lead > 0 ? (
        <span
          className={`absolute inset-y-0 border-l border-paper transition-[left,width] duration-200 ease-out ${low ? "bg-clay" : "bg-teal"}`}
          style={{ left: `${shared}%`, width: `${lead}%` }}
        />
      ) : null}
    </span>
  );
}

/** The 0 / 50 / 100 scale that sits above a column of score bars, on the same left edge. */
export function ScoreAxis({ side }: { side: Side }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex w-28 shrink-0 items-center">
        <SideChip side={side} />
      </span>
      <span aria-hidden="true" className="figure relative block h-4 min-w-0 flex-1 text-[12px] leading-4 text-muted">
        <span className="absolute left-0">0</span>
        <span className="absolute left-1/2 -translate-x-1/2">50</span>
        <span className="absolute right-0">100</span>
      </span>
    </div>
  );
}

export function ScoreCell({ row, side }: { row: ScoreRow; side: Side }) {
  const t = useT();
  const locale = useLocale();
  const value = row[side];
  if (value === null) {
    return <p className="text-[15px] leading-6 text-muted">{t("compare.two.noScore", { noun: row.noun })}</p>;
  }
  const lead = row.better === side;
  return (
    <>
      <div className="flex h-6 items-center gap-3">
        <span className={VALUE_BLOCK}>
          <span className={`${NUMBER} ${lead ? "font-semibold" : "font-normal"}`}>{value}</span>
          <span className="whitespace-nowrap text-base leading-none text-loam-2">{scoreWord(value, locale)}</span>
        </span>
        <ScoreBar value={value} lead={lead ? row.by : 0} />
      </div>
      <Outcome gap={row} side={side}>
        {t("compare.two.better", { points: pointsWord(row.by, t), noun: row.noun })}
      </Outcome>
    </>
  );
}

// --- fit -------------------------------------------------------------------------------------

export function FitCell({ fit, gap, side }: { fit: number | null; gap: Gap; side: Side }) {
  const t = useT();
  if (fit === null) {
    return (
      <EmptyState>{t("compare.two.fitMissing")}</EmptyState>
    );
  }
  const lead = gap.better === side;
  // A gap under CLOSE_CALL_POINTS is noise in an estimate, so it is not called "better": the same
  // neutral mark as a tie, on both sides.
  const close = (gap.better === "a" || gap.better === "b") && gap.by < CLOSE_CALL_POINTS;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      <p className="flex items-baseline gap-2">
        <span className={`figure text-[clamp(1.75rem,1.15rem+2.5vw,2.5rem)] leading-none tracking-[-0.03em] text-loam ${lead && !close ? "font-semibold" : "font-medium"}`}>
          {fit}
        </span>
        <span className="text-[14px] text-muted">{t("compare.two.outOf")}</span>
      </p>
      {close ? (
        <SameMark>{t("compare.two.tooClose")}</SameMark>
      ) : lead ? (
        <BetterMark>{t("compare.two.betterFit", { points: pointsWord(gap.by, t) })}</BetterMark>
      ) : gap.better === "same" ? (
        <SameMark />
      ) : null}
    </div>
  );
}

// --- bare soil -------------------------------------------------------------------------------

/**
 * A plain proportion: the bare share of the year hatched (as in the season bars), the rest covered.
 * It does not say which months are bare, so it carries no month dividers and does not read as a
 * calendar.
 */
function BareShareBar({ months }: { months: number }) {
  const share = (Math.min(12, Math.max(0, months)) / 12) * 100;
  return (
    <span aria-hidden="true" className="relative block h-3 min-w-0 flex-1 overflow-hidden rounded-[3px] bg-teal-soft ring-1 ring-inset ring-loam/15">
      {share > 0 ? (
        <span
          className="fill-bare-hatch absolute inset-y-0 left-0 border-r border-loam/40 transition-[width] duration-200 ease-out"
          style={{ width: `${share}%` }}
        />
      ) : null}
    </span>
  );
}

export function BareCell({ info, gap, side }: { info: BareMonths; gap: Gap; side: Side }) {
  const t = useT();
  const locale = useLocale();
  if (info.months === null) return <EmptyState>{info.why}</EmptyState>;
  const lead = gap.better === side;
  return (
    <>
      <div className="flex h-6 items-center gap-3">
        <span className={VALUE_BLOCK}>
          <span className={`${NUMBER} ${lead ? "font-semibold" : "font-normal"}`}>{formatMonths(info.months, locale)}</span>
          <span className="whitespace-nowrap text-base leading-none text-loam-2">
            {monthWord(info.months, t)}
            <span className="sr-only">{t("compare.two.bareSr")}</span>
          </span>
        </span>
        <BareShareBar months={info.months} />
      </div>
      <Outcome gap={gap} side={side}>
        {t("compare.two.fewerBare", { n: formatMonths(gap.by, locale), unit: monthWord(gap.by, t) })}
      </Outcome>
    </>
  );
}

// --- in words --------------------------------------------------------------------------------

export type WordsKind = "gain" | "gap" | "check";

const WORDS: Record<WordsKind, { glyph: keyof typeof GLYPHS; tone: string; empty: MessageKey }> = {
  gain: { glyph: "plus", tone: "text-teal", empty: "compare.two.words.emptyGain" },
  gap: { glyph: "question", tone: "text-muted", empty: "compare.two.words.emptyGap" },
  check: { glyph: "pin", tone: "text-clay", empty: "compare.two.words.emptyCheck" },
};

export function WordsList({ items, kind }: { items: readonly string[]; kind: WordsKind }) {
  const t = useT();
  const style = WORDS[kind];
  if (items.length === 0) return <EmptyState>{t(style.empty)}</EmptyState>;
  return (
    <ul role="list" className="space-y-2">
      {items.map((text, i) => (
        <li key={i} className="flex gap-2 text-base leading-snug text-loam">
          <Glyph name={style.glyph} className={`mt-[3px] ${style.tone}`} />
          <span className="min-w-0">{text}</span>
        </li>
      ))}
    </ul>
  );
}
