// "Compared with what you grow now": the product's core contrast, printed on every alternative card
// under the season bars. Bare months first, then the three largest score gains and the largest
// loss, so a rotation's trade-off is visible without opening the side-by-side. Gains are
// field-green and losses clay, always with a sign and the words (Low, Best), never colour alone.

import type { ReactNode } from "react";

import { bareChange, scoreChanges, type RotationBaseline, type ScoreChange } from "@/components/compare/baseline";
import { scoreWord } from "@/components/shared/format";
import type { StrategyScores } from "@/lib/types";

type Tone = "good" | "bad" | "flat";

const TONE: Record<Tone, string> = { good: "text-field-green", bad: "text-clay", flat: "text-muted" };

function Row({
  label,
  note,
  delta,
  spoken,
  tone,
  children,
}: {
  label: string;
  /** A small line under the label ("gross revenue"). */
  note?: string;
  /** The change as printed, with its sign ("+48", "−10"); empty when there is none. */
  delta: string;
  /** The change in words, for screen readers. */
  spoken: string;
  tone: Tone;
  children: ReactNode;
}) {
  return (
    <li className="flex items-baseline gap-3">
      <span className="w-[88px] shrink-0 text-loam-2">
        {label}
        {note ? <span className="block text-[13px] leading-tight text-muted">{note}</span> : null}
      </span>
      <span className="min-w-0 flex-1 whitespace-nowrap text-loam">{children}</span>
      <span className={`figure shrink-0 text-right font-medium ${TONE[tone]}`}>
        <span aria-hidden="true">{delta}</span>
        {delta ? <span className="sr-only">{spoken}</span> : null}
      </span>
    </li>
  );
}

function Arrow() {
  return (
    <>
      <span aria-hidden="true" className="px-1 text-muted">
        →
      </span>
      <span className="sr-only"> to </span>
    </>
  );
}

function ScoreRow({ change }: { change: ScoreChange }) {
  const up = change.delta > 0;
  const size = Math.abs(change.delta);
  return (
    <Row
      label={change.label}
      note={change.key === "market" ? "gross revenue" : undefined}
      delta={`${up ? "+" : "−"}${size}`}
      spoken={`, ${size} ${size === 1 ? "point" : "points"} ${up ? "higher" : "lower"} than what you grow now`}
      tone={up ? "good" : "bad"}
    >
      <span className="figure">{change.was}</span> {scoreWord(change.was)}
      <Arrow />
      <span className="figure">{change.now}</span> {scoreWord(change.now)}
    </Row>
  );
}

export function BaselineBlock({
  scores,
  baseline,
  bareMonths,
}: {
  /** This rotation's scores (effective: the what-if's while one is active). */
  scores: StrategyScores;
  baseline: RotationBaseline;
  /** This rotation's bare months a year; null when its crops could not all be placed. */
  bareMonths: number | null;
}) {
  const changes = scoreChanges(scores, baseline.scores);
  const bare = bareChange(baseline.bareMonths, bareMonths);
  if (!bare && changes.gains.length === 0 && !changes.loss && !changes.aboutTheSame) return null;

  return (
    <div className="mt-4 border-t border-line pt-3">
      <h4 className="font-sans text-[14px] font-medium tracking-normal text-loam">Compared with what you grow now</h4>
      <ul role="list" className="mt-2 flex flex-col gap-1.5 text-[14px] leading-snug">
        {bare ? (
          <Row
            label="Bare soil"
            delta={bare.delta}
            spoken={`, ${bare.better ? "fewer" : "more"} bare months a year than what you grow now`}
            tone={bare.better === null ? "flat" : bare.better ? "good" : "bad"}
          >
            <span className="figure">{bare.was}</span>
            <Arrow />
            <span className="figure">{bare.now}</span> months a year
          </Row>
        ) : null}
        {changes.gains.map((change) => (
          <ScoreRow key={change.key} change={change} />
        ))}
        {changes.loss ? <ScoreRow change={changes.loss} /> : null}
        {changes.aboutTheSame ? <li className="text-loam-2">Scores about the same.</li> : null}
      </ul>
    </div>
  );
}
