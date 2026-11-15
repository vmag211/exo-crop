// The seven strategy scores for one card: label, number out of 100 and a word (never colour
// alone), with a bar underneath. On the non-current strategies a thin line on each bar marks the
// score of what you grow now, and the change from it is written as a signed number.
// Server-safe. Scores come straight from the strategy in data/fields/choluteca.json.

import { scoreWord } from "@/components/shared/format";
import type { ScoreKey, StrategyScores } from "@/lib/types";

/** Fixed order and plain labels (the data key "market" is shown as Income). */
export const SCORE_ROWS: readonly { key: ScoreKey; label: string }[] = [
  { key: "water", label: "Water" },
  { key: "soil", label: "Soil" },
  { key: "erosion", label: "Erosion" },
  { key: "nitrogen", label: "Nitrogen" },
  { key: "pests", label: "Pests" },
  { key: "climateFit", label: "Climate fit" },
  { key: "market", label: "Income" },
];

function valid(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

const clamp = (n: number) => Math.min(100, Math.max(0, n));

export function ScoreRows({
  scores,
  baseline,
  baselineName,
}: {
  scores: Partial<StrategyScores> | undefined;
  /** Scores of what you grow now; omit on the current strategy itself. */
  baseline?: Partial<StrategyScores>;
  baselineName?: string;
}) {
  return (
    <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
      {SCORE_ROWS.map(({ key, label }) => {
        const value = scores?.[key];
        const base = baseline?.[key];
        if (!valid(value)) {
          return (
            <li key={key} className="flex items-baseline justify-between gap-3 text-[15px]">
              <span className="font-medium text-loam">{label}</span>
              <span className="text-muted">No score on file</span>
            </li>
          );
        }
        const rounded = Math.round(value);
        const delta = valid(base) ? rounded - Math.round(base) : null;
        return (
          <li key={key}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[15px] font-medium text-loam">{label}</span>
              <span className="flex items-baseline gap-2">
                <span className="figure text-[15px] font-medium text-loam">
                  {rounded}
                  <span className="sr-only"> out of 100</span>
                </span>
                <span className="w-9 text-[14px] text-loam-2">{scoreWord(rounded)}</span>
                {baseline ? (
                  <span className="figure w-9 text-right text-[13px] text-muted">
                    {delta === null ? (
                      ""
                    ) : delta === 0 ? (
                      "same"
                    ) : (
                      <>
                        {delta > 0 ? "+" : "−"}
                        {Math.abs(delta)}
                        <span className="sr-only">
                          {" "}
                          points {delta > 0 ? "higher" : "lower"} than {baselineName ?? "what you grow now"}
                        </span>
                      </>
                    )}
                  </span>
                ) : null}
              </span>
            </div>
            <div aria-hidden="true" className="relative mt-1.5 h-2 rounded-full bg-sage-soft">
              <div
                className={`h-full rounded-full ${scoreWord(rounded) === "Low" ? "bg-clay" : "bg-field-green"}`}
                style={{ width: `${clamp(value)}%` }}
              />
              {baseline && valid(base) ? (
                <span
                  className="absolute -top-[3px] h-[14px] w-[2px] rounded-full bg-loam"
                  style={{ left: `calc(${clamp(base)}% - 1px)` }}
                />
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
