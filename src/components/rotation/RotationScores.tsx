"use client";

// The seven scores for this rotation, each with its number (mono) and a word (never colour alone), on
// a teal fill over a teal-soft track. Scores come from the field file; when ?scenario= names a what-if,
// they come from data/scenarios.json instead (same as Compare), with the change from today beside each
// one. A score the data lacks says "Not enough data" rather than a number.
// useSearchParams sits inside Suspense because the page is prerendered; the fallback shows today.

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useId } from "react";

import { Icon } from "@/components/shared/Icon";
import { scoreWord } from "@/components/shared/format";
import { rotationHref } from "@/components/shared/nav";
import { isBaseline, scenarioFromParam } from "@/components/shared/scenarios";
import type { ScoreKey, StrategyScores } from "@/lib/types";

const ROWS: { key: ScoreKey; label: string }[] = [
  { key: "water", label: "Water" },
  { key: "soil", label: "Soil" },
  { key: "erosion", label: "Erosion" },
  { key: "nitrogen", label: "Nitrogen" },
  { key: "pests", label: "Pests" },
  { key: "climateFit", label: "Climate fit" },
  { key: "market", label: "Income" },
];

export type RotationScoresProps = {
  fieldId: string;
  strategyId: string;
  /** Today's scores, from the field file. */
  scores: StrategyScores;
  /** This rotation's scores under each what-if: scenario key -> scores. */
  scenarioScores: Record<string, StrategyScores>;
  /** Plain words under the scores about what Income means. */
  incomeNote: string;
};

function valid(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

function Delta({ change }: { change: number }) {
  if (change === 0) return <span className="text-caption text-muted">same as today</span>;
  const up = change > 0;
  return (
    <span className="figure text-[13px] text-muted">
      {up ? "+" : "−"}
      {Math.abs(change)}
      <span className="sr-only">{up ? " points higher than today" : " points lower than today"}</span>
    </span>
  );
}

function ScoresView({ fieldId, strategyId, scores, scenarioScores, incomeNote, scenarioKey }: RotationScoresProps & { scenarioKey: string | null }) {
  const titleId = useId();
  const def = scenarioFromParam(scenarioKey);
  const active = !isBaseline(def);
  const future = active ? scenarioScores?.[def.key] : undefined;
  // A live field's rotation can arrive with no scores object at all: every row then says so.
  const today: Partial<StrategyScores> = scores ?? {};
  const shown: Partial<StrategyScores> = future ?? today;

  return (
    <section aria-labelledby={titleId}>
      <p className="eyebrow">Scores</p>
      <h2 id={titleId} className="mt-1 text-h3 text-loam">
        How it scores
      </h2>
      <p className="mt-2 max-w-[34em] text-[15px] leading-snug text-loam-2">
        Seven scores for your field, each out of 100. Higher is better. They are Exo Crop&rsquo;s own estimates, not measurements: standard crop facts matched to
        this field&rsquo;s satellite record (the datasets are listed under The evidence below).
      </p>

      {active ? (
        <p className="mt-4 flex items-start gap-2.5 rounded-control border border-sage bg-teal-soft px-4 py-3 text-[15px] leading-snug text-loam">
          <Icon name="info" className="mt-0.5 text-teal" />
          <span>
            {future ? (
              <>
                {def.showing}: <span className="figure">{def.detail}</span>.{" "}
              </>
            ) : (
              <>We have no scores for this what-if on this rotation, so these are today&rsquo;s. </>
            )}
            <Link href={rotationHref(fieldId, strategyId)} className="font-medium text-teal underline">
              Back to today
            </Link>
          </span>
        </p>
      ) : null}

      <ul className="m-0 mt-6 grid list-none grid-cols-1 gap-x-12 gap-y-5 p-0 md:grid-flow-col md:grid-cols-2 md:grid-rows-4">
        {ROWS.map(({ key, label }) => {
          const score = shown[key];
          const base = today[key];
          const ok = valid(score);
          const pct = ok ? Math.min(100, Math.max(0, score)) : 0;
          const change = future && ok && valid(base) ? score - base : null;
          const low = ok && scoreWord(score) === "Low";
          return (
            <li key={key}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-small font-medium text-loam">{label}</span>
                {ok ? (
                  <span className="flex items-baseline gap-2">
                    <span className="figure text-[15px] font-medium text-loam">{score}</span>
                    <span className="sr-only">out of 100,</span>
                    <span className="text-small text-loam-2">{scoreWord(score)}</span>
                    {change !== null ? <Delta change={change} /> : null}
                  </span>
                ) : (
                  <span className="text-small text-muted">Not enough data</span>
                )}
              </div>
              <div aria-hidden="true" className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-teal-soft">
                {/* Under 40 ("Low") is clay, so a weak score does not look as good as a strong one; the word stays beside it. */}
                <span
                  className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-200 ease-out ${low ? "bg-clay" : "bg-teal"}`}
                  style={{ width: `${pct}%` }}
                />
                {[40, 60, 80].map((t) => (
                  <span key={t} className="absolute inset-y-0 w-px bg-paper/70" style={{ left: `${t}%` }} />
                ))}
              </div>
            </li>
          );
        })}
      </ul>

      <p className="mt-6 max-w-[34em] text-small text-loam-2">{incomeNote}</p>
      <p className="mt-1.5 text-caption text-muted">
        The word beside each score: Low is under <span className="figure">40</span>, Fair is <span className="figure">40</span> to{" "}
        <span className="figure">59</span>, Good is <span className="figure">60</span> to <span className="figure">79</span>, Best is{" "}
        <span className="figure">80</span> or more.
      </p>
    </section>
  );
}

function WithScenario(props: RotationScoresProps) {
  return <ScoresView {...props} scenarioKey={useSearchParams().get("scenario")} />;
}

export function RotationScores(props: RotationScoresProps) {
  return (
    <Suspense fallback={<ScoresView {...props} scenarioKey={null} />}>
      <WithScenario {...props} />
    </Suspense>
  );
}
