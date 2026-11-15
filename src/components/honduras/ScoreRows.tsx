// The seven strategy scores for one card: label, a word (Low, Fair, Good, Best) and the mono number
// out of 100, with a teal bar on a teal-soft track underneath. Never colour alone: the word and
// the number carry the score. On the options that are not what you grow now, a thin line on each
// track marks the score of what you grow now and the change from it is written as a signed number.
// Server-safe. Scores come straight from the strategy in data/fields/choluteca.json.

import { scoreWord } from "@/components/shared/format";
import { getLocale, getT } from "@/lib/i18n/server";
import type { MessageKey } from "@/lib/i18n/translate";
import type { ScoreKey, StrategyScores } from "@/lib/types";

/** Fixed order and plain labels (the data key "market" is shown as Income). `label` is a message key. */
export const SCORE_ROWS: readonly { key: ScoreKey; label: MessageKey }[] = [
  { key: "water", label: "honduras.score.water" },
  { key: "soil", label: "honduras.score.soil" },
  { key: "erosion", label: "honduras.score.erosion" },
  { key: "nitrogen", label: "honduras.score.nitrogen" },
  { key: "pests", label: "honduras.score.pests" },
  { key: "climateFit", label: "honduras.score.climateFit" },
  { key: "market", label: "honduras.score.market" },
];

function valid(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

const clamp = (n: number) => Math.min(100, Math.max(0, n));

export async function ScoreRows({
  scores,
  baseline,
  baselineName,
}: {
  scores: Partial<StrategyScores> | undefined;
  /** Scores of what you grow now; leave out on the current strategy itself. */
  baseline?: Partial<StrategyScores>;
  baselineName?: string;
}) {
  const locale = await getLocale();
  const t = await getT();
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {SCORE_ROWS.map(({ key, label: labelKey }) => {
        const label = t(labelKey);
        const value = scores?.[key];
        const base = baseline?.[key];
        if (!valid(value)) {
          return (
            <li key={key} className="flex items-baseline justify-between gap-3 text-small">
              <span className="font-medium text-loam">{label}</span>
              <span className="text-muted">{t("honduras.score.none")}</span>
            </li>
          );
        }
        const rounded = Math.round(value);
        const delta = valid(base) ? rounded - Math.round(base) : null;
        return (
          <li key={key}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-small font-medium text-loam">{label}</span>
              <span className="flex items-baseline gap-2">
                <span className="text-small text-loam-2">{scoreWord(rounded, locale)}</span>
                <span className="figure w-6 text-right text-small font-medium text-loam">
                  {rounded}
                  <span className="sr-only"> {t("honduras.score.outOf")}</span>
                </span>
                {baseline ? (
                  <span className="figure w-8 text-right text-caption text-muted">
                    {delta === null ? null : delta === 0 ? (
                      t("honduras.score.same")
                    ) : (
                      <>
                        {delta > 0 ? "+" : "−"}
                        {Math.abs(delta)}
                        <span className="sr-only">
                          {" "}
                          {t(delta > 0 ? "honduras.score.higher" : "honduras.score.lower", {
                            name: baselineName ?? t("honduras.score.growNow"),
                          })}
                        </span>
                      </>
                    )}
                  </span>
                ) : null}
              </span>
            </div>
            <div aria-hidden="true" className="relative mt-1.5 h-2 rounded-full bg-teal-soft">
              <div className="h-full rounded-full bg-teal" style={{ width: `${clamp(value)}%` }} />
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
