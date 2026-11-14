// Seven labelled score bars in a fixed order (Water, Soil, Erosion, Nitrogen, Pests, Climate fit,
// Income), each with its number and a word. The rows the grower chose as priorities are marked.
// When a what-if scenario is active, each row also shows the change from today's score.

import { scoreWord } from "@/components/shared/format";
import { SCORE_ROWS } from "@/components/compare/compareState";
import type { ScoreKey, StrategyScores } from "@/lib/types";

export type ScoreBarsProps = {
  scores: StrategyScores;
  /** Today's scores, to show the change when a scenario is active. */
  today?: StrategyScores | null;
  focus?: readonly ScoreKey[];
  faded?: boolean;
};

const valid = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

export function ScoreBars({ scores, today, focus = [], faded = false }: ScoreBarsProps) {
  return (
    <dl className="grid grid-cols-[80px_1fr_24px_minmax(36px,auto)] items-center gap-x-2.5 gap-y-[7px] text-[14px]">
      {SCORE_ROWS.map((row) => {
        const raw = scores[row.key];
        const on = focus.includes(row.key);
        if (!valid(raw)) {
          return (
            <div key={row.key} className="contents">
              <dt className="text-loam-2">{row.label}</dt>
              <dd className="col-span-3 m-0 text-[13px] text-muted">No score on file</dd>
            </div>
          );
        }
        const n = Math.round(Math.min(100, Math.max(0, raw)));
        const was = today && valid(today[row.key]) ? Math.round(today[row.key]) : null;
        const delta = was === null ? 0 : n - was;
        return (
          <div key={row.key} className="contents">
            <dt className={`flex items-center gap-1.5 ${on ? "font-medium text-loam" : "text-loam-2"}`}>
              {row.label}
              {on ? <span aria-hidden="true" className="size-1.5 rounded-full bg-field-green" /> : null}
              {on ? <span className="sr-only">(your priority)</span> : null}
            </dt>
            <dd className="m-0">
              <span
                aria-hidden="true"
                className={`relative block h-2 overflow-hidden rounded-full bg-line/60 transition-opacity duration-200 ${faded ? "opacity-55" : ""}`}
              >
                {was !== null && delta !== 0 ? (
                  <span
                    className="absolute inset-y-0 left-0 rounded-full border-r-2 border-loam/40"
                    style={{ width: `${Math.min(100, Math.max(0, was))}%` }}
                  />
                ) : null}
                <span
                  className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-250 motion-reduce:transition-none ${
                    on ? "bg-field-green" : "bg-field-green/60"
                  }`}
                  style={{ width: `${n}%` }}
                />
              </span>
            </dd>
            <dd className="figure m-0 text-right font-medium text-loam">
              {n}
              <span className="sr-only"> out of 100</span>
            </dd>
            <dd className="m-0 text-[13px] text-muted">
              {scoreWord(n)}
              {delta !== 0 ? (
                <span className={`figure ml-1 ${delta < 0 ? "text-clay" : "text-field-green"}`}>
                  <span aria-hidden="true">{delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`}</span>
                  <span className="sr-only">
                    , {Math.abs(delta)} {delta > 0 ? "higher" : "lower"} than today ({was})
                  </span>
                </span>
              ) : null}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
