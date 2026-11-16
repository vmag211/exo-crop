// "Compared with what you grow now": the product's core contrast, printed on every alternative card
// under the season bars. Bare months first, then the three largest score gains and the largest
// loss, so a rotation's trade-off is visible without opening the side-by-side. Gains are
// teal and losses clay, always with a sign and the words (Low, Best), never colour alone.

import type { ReactNode } from "react";

import { bareChange, scoreChanges, type RotationBaseline, type ScoreChange } from "@/components/compare/baseline";
import { scoreLabel } from "@/components/compare/compareState";
import { scoreWord } from "@/components/shared/format";
import { useLocale, useT } from "@/lib/i18n/client";
import type { StrategyScores } from "@/lib/types";

type Tone = "good" | "bad" | "flat";

const TONE: Record<Tone, string> = { good: "text-teal", bad: "text-clay", flat: "text-muted" };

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
      <span className="min-w-0 flex-1 text-loam sm:whitespace-nowrap">{children}</span>
      <span className={`figure shrink-0 text-right font-medium ${TONE[tone]}`}>
        <span aria-hidden="true">{delta}</span>
        {delta ? <span className="sr-only">{spoken}</span> : null}
      </span>
    </li>
  );
}

function Arrow() {
  const t = useT();
  return (
    <>
      <span aria-hidden="true" className="px-1 text-muted">
        →
      </span>
      <span className="sr-only">{t("compare.base.to")}</span>
    </>
  );
}

function ScoreRow({ change }: { change: ScoreChange }) {
  const t = useT();
  const locale = useLocale();
  const up = change.delta > 0;
  const size = Math.abs(change.delta);
  return (
    <Row
      label={scoreLabel(t, change.key)}
      note={change.key === "market" ? t("compare.base.gross") : undefined}
      delta={`${up ? "+" : "−"}${size}`}
      spoken={t(`compare.base.${up ? "higher" : "lower"}.${size === 1 ? "one" : "other"}`, { n: size })}
      tone={up ? "good" : "bad"}
    >
      <span className="figure">{change.was}</span> {scoreWord(change.was, locale)}
      <Arrow />
      <span className="figure">{change.now}</span> {scoreWord(change.now, locale)}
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
  const t = useT();
  const locale = useLocale();
  const changes = scoreChanges(scores, baseline.scores);
  const bare = bareChange(baseline.bareMonths, bareMonths, locale);
  if (!bare && changes.gains.length === 0 && !changes.loss && !changes.aboutTheSame) return null;

  return (
    <div className="mt-4 border-t border-line pt-3">
      <h4 className="text-small font-medium tracking-normal text-loam">{t("compare.base.title")}</h4>
      <ul role="list" className="mt-2 flex flex-col gap-1.5 text-[14px] leading-snug">
        {bare ? (
          <Row
            label={t("compare.base.bare")}
            delta={bare.delta}
            spoken={t(bare.better ? "compare.base.fewer" : "compare.base.more")}
            tone={bare.better === null ? "flat" : bare.better ? "good" : "bad"}
          >
            <span className="figure">{bare.was}</span>
            <Arrow />
            <span className="figure">{bare.now}</span> {t("compare.base.monthsYear")}
          </Row>
        ) : null}
        {changes.gains.map((change) => (
          <ScoreRow key={change.key} change={change} />
        ))}
        {changes.loss ? <ScoreRow change={changes.loss} /> : null}
        {changes.aboutTheSame ? <li className="text-loam-2">{t("compare.base.same")}</li> : null}
      </ul>
    </div>
  );
}
