// Seven labelled score bars in a fixed order (Water, Soil, Erosion, Nitrogen, Pests, Climate fit,
// Income), each with its number (mono) and a word. A teal fill on a teal-soft track; the rows the grower
// raised as priorities are marked with a dot and a heavier label. When a what-if scenario is active,
// each row also shows the change from today's score.
//
// Every bar is drawn to the same scale on every card: the label, number, word and change columns
// are fixed widths that depend only on whether a what-if is active, so the track (and with it the
// length of a given score) never varies from one card to the next.
// A Low score (under 40) is filled in clay, not teal, and always carries the number and the word
// "Low": colour is never the only signal.

import { scoreWord } from "@/components/shared/format";
import { SCORE_ROWS, scoreLabel } from "@/components/compare/compareState";
import { useLocale, useT } from "@/lib/i18n/client";
import type { ScoreKey, StrategyScores } from "@/lib/types";

export type ScoreBarsProps = {
  scores: StrategyScores;
  /** Today's scores, to show the change when a scenario is active. */
  today?: StrategyScores | null;
  focus?: readonly ScoreKey[];
  faded?: boolean;
  /**
   * A what-if is active, so every card keeps a column for the change from today. Defaults to
   * whether `today` is given; pass it when some cards in the list have no what-if scores, so
   * their bars still match the others.
   */
  scenarioActive?: boolean;
};

const valid = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

// label | track | number | word [| change]. Whole class names, so Tailwind can see them.
const COLUMNS_TODAY = "grid-cols-[92px_minmax(0,1fr)_26px_36px]";
const COLUMNS_SCENARIO = "grid-cols-[92px_minmax(0,1fr)_26px_36px_32px]";

export function ScoreBars({ scores, today, focus = [], faded = false, scenarioActive }: ScoreBarsProps) {
  const t = useT();
  const locale = useLocale();
  const withChange = scenarioActive ?? !!today;
  return (
    <dl className={`m-0 grid ${withChange ? COLUMNS_SCENARIO : COLUMNS_TODAY} items-center gap-x-2.5 gap-y-[9px] text-small`}>
      {SCORE_ROWS.map((row) => {
        const raw = scores[row.key];
        const on = focus.includes(row.key);
        if (!valid(raw)) {
          return (
            <div key={row.key} className="contents">
              <dt className="text-loam-2">{scoreLabel(t, row.key)}</dt>
              <dd className="col-[2/-1] m-0 text-caption text-muted">{t("compare.bars.noData")}</dd>
            </div>
          );
        }
        const n = Math.round(Math.min(100, Math.max(0, raw)));
        const was = today && valid(today[row.key]) ? Math.round(today[row.key]) : null;
        const delta = was === null ? 0 : n - was;
        const fill = scoreWord(n) === "Low" ? "bg-clay" : "bg-teal";
        return (
          <div key={row.key} className="contents">
            <dt className={`flex items-center gap-1.5 ${on ? "font-semibold text-loam" : "text-loam-2"}`}>
              {scoreLabel(t, row.key)}
              {on ? <span aria-hidden="true" className="size-1.5 rounded-full bg-teal" /> : null}
              {on ? <span className="sr-only">{t("compare.bars.priority")}</span> : null}
            </dt>
            <dd className="m-0">
              <span
                aria-hidden="true"
                className={`relative block h-2 overflow-hidden rounded-full bg-teal-soft transition-opacity duration-200 ${faded ? "opacity-55" : ""}`}
              >
                <span
                  className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-250 motion-reduce:transition-none ${fill}`}
                  style={{ width: `${n}%` }}
                />
                {/* Today's score, drawn after the fill so the tick still shows when the score rose. */}
                {was !== null && delta !== 0 ? (
                  <span
                    className="absolute inset-y-0 left-0 border-r-2 border-loam/70"
                    style={{ width: `${Math.min(100, Math.max(0, was))}%` }}
                  />
                ) : null}
              </span>
            </dd>
            <dd className="figure m-0 text-right font-medium text-loam">
              {n}
              <span className="sr-only">{t("compare.bars.outOf")}</span>
            </dd>
            <dd className="m-0 text-caption text-muted">{scoreWord(n, locale)}</dd>
            {withChange ? (
              <dd className={`figure m-0 text-right text-caption ${delta < 0 ? "text-clay" : "text-teal"}`}>
                {delta !== 0 ? (
                  <>
                    <span aria-hidden="true">{delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`}</span>
                    <span className="sr-only">
                      {t(delta > 0 ? "compare.bars.higher" : "compare.bars.lower", { n: Math.abs(delta), was: was ?? "" })}
                    </span>
                  </>
                ) : null}
              </dd>
            ) : null}
          </div>
        );
      })}
    </dl>
  );
}
