"use client";

// The seven scores for this rotation, each with its number (mono) and a word (never colour alone), on
// a teal fill over a teal-soft track. Scores come from the field file; when ?scenario= names a what-if,
// they come from data/scenarios.json instead (same as Compare), with the change from today beside each
// one. A score the data lacks says "Not enough data" rather than a number.
// useSearchParams sits inside Suspense because the page is prerendered; the fallback shows today.

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useId } from "react";

import { scoreLabel } from "@/components/compare/compareState";
import { fillNodes } from "@/components/compare/richText";
import { Icon } from "@/components/shared/Icon";
import { scoreWord } from "@/components/shared/format";
import { rotationHref } from "@/components/shared/nav";
import { isBaseline, scenarioFromParam, scenarioText } from "@/components/shared/scenarios";
import { useLocale, useT } from "@/lib/i18n/client";
import type { ScoreKey, StrategyScores } from "@/lib/types";

const ROW_KEYS: ScoreKey[] = ["water", "soil", "erosion", "nitrogen", "pests", "climateFit", "market"];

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
  const t = useT();
  if (change === 0) return <span className="text-caption text-muted">{t("rotation.scores.same")}</span>;
  const up = change > 0;
  return (
    <span className="figure text-[13px] text-muted">
      {up ? "+" : "−"}
      {Math.abs(change)}
      <span className="sr-only">{up ? t("rotation.scores.higher") : t("rotation.scores.lower")}</span>
    </span>
  );
}

function ScoresView({ fieldId, strategyId, scores, scenarioScores, incomeNote, scenarioKey }: RotationScoresProps & { scenarioKey: string | null }) {
  const t = useT();
  const locale = useLocale();
  const titleId = useId();
  const def = scenarioFromParam(scenarioKey);
  const words = scenarioText(def, locale);
  const active = !isBaseline(def);
  const future = active ? scenarioScores?.[def.key] : undefined;
  // A live field's rotation can arrive with no scores object at all: every row then says so.
  const today: Partial<StrategyScores> = scores ?? {};
  const shown: Partial<StrategyScores> = future ?? today;

  return (
    <section aria-labelledby={titleId}>
      <p className="eyebrow">{t("rotation.scores.eyebrow")}</p>
      <h2 id={titleId} className="mt-1 text-h3 text-loam">
        {t("rotation.scores.heading")}
      </h2>
      <p className="mt-2 max-w-[34em] text-[15px] leading-snug text-loam-2">
        {t("rotation.scores.intro")}
      </p>

      {active ? (
        <p className="mt-4 flex items-start gap-2.5 rounded-control border border-sage bg-teal-soft px-4 py-3 text-[15px] leading-snug text-loam">
          <Icon name="info" className="mt-0.5 text-teal" />
          <span>
            {future ? (
              <>
                {fillNodes(t("rotation.scores.future", { showing: words.showing ?? "" }), {
                  detail: <span className="figure">{words.detail}</span>,
                })}{" "}
              </>
            ) : (
              <>{t("rotation.scores.noFuture")} </>
            )}
            <Link href={rotationHref(fieldId, strategyId)} className="font-medium text-teal underline">
              {t("rotation.scores.back")}
            </Link>
          </span>
        </p>
      ) : null}

      <ul className="m-0 mt-6 grid list-none grid-cols-1 gap-x-12 gap-y-5 p-0 md:grid-flow-col md:grid-cols-2 md:grid-rows-4">
        {ROW_KEYS.map((key) => {
          const score = shown[key];
          const base = today[key];
          const ok = valid(score);
          const pct = ok ? Math.min(100, Math.max(0, score)) : 0;
          const change = future && ok && valid(base) ? score - base : null;
          const low = ok && scoreWord(score) === "Low";
          return (
            <li key={key}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-small font-medium text-loam">{scoreLabel(t, key)}</span>
                {ok ? (
                  <span className="flex items-baseline gap-2">
                    <span className="figure text-[15px] font-medium text-loam">{score}</span>
                    <span className="sr-only">{t("rotation.scores.outOf")}</span>
                    <span className="text-small text-loam-2">{scoreWord(score, locale)}</span>
                    {change !== null ? <Delta change={change} /> : null}
                  </span>
                ) : (
                  <span className="text-small text-muted">{t("rotation.scores.noData")}</span>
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
        {fillNodes(
          t("rotation.scores.legend", {
            low: scoreWord(0, locale),
            fair: scoreWord(40, locale),
            good: scoreWord(60, locale),
            best: scoreWord(80, locale),
          }),
          {
            n40: <span className="figure">40</span>,
            n59: <span className="figure">59</span>,
            n60: <span className="figure">60</span>,
            n79: <span className="figure">79</span>,
            n80: <span className="figure">80</span>,
          },
        )}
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
