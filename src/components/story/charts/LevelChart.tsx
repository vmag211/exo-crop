// Erosion risk: the level as a three-step gauge (low, medium and high all labelled, steps up to the
// current level filled in its risk colour next to its risk word), then the reasons as a ruled list:
// label, then the value with its number set as a figure in Geist Mono.
// This is the one chart where risk colours appear, and always beside the word.

import { RISK_COLOR } from "@/components/shared/RiskLevel";
import { riskWord } from "@/components/shared/format";
import { ChartEmpty, ChartSubtitle } from "@/components/story/charts/parts";
import { parseLevel } from "@/components/story/charts/guards";
import { splitFigure } from "@/components/story/charts/scale";
import { getLocale } from "@/lib/i18n/server";
import { makeT } from "@/lib/i18n/translate";
import type { RiskLevel } from "@/lib/types";

const STEPS: readonly RiskLevel[] = ["low", "medium", "high"];

// Async Server Component (it reads the page's language): render it from Server Components only.
export async function LevelChart({ data }: { data: unknown }) {
  const locale = await getLocale();
  const t = makeT(locale);
  const parsed = parseLevel(data, locale);
  if (!parsed.ok) return <ChartEmpty reason={parsed.reason} />;
  const { level, reasons } = parsed.data;
  const current = STEPS.indexOf(level);

  return (
    <div>
      <ChartSubtitle>{t("story.chart.level.subtitle")}</ChartSubtitle>

      <ol className="mt-3 grid grid-cols-3 gap-1.5" aria-label={t("story.chart.level.aria", { level: riskWord(level, locale).toLowerCase() })}>
        {STEPS.map((step, i) => {
          const isCurrent = i === current;
          return (
            <li key={step}>
              <span
                aria-hidden="true"
                className="block h-3 rounded-full"
                style={{ background: isCurrent ? RISK_COLOR[step] : `color-mix(in srgb, ${RISK_COLOR[step]} 22%, var(--color-paper))` }}
              />
              <span
                className={`mt-2 flex items-center gap-1.5 font-mono text-[12px] uppercase leading-none tracking-[0.06em] ${
                  isCurrent ? "font-medium text-loam" : "text-muted"
                }`}
              >
                {riskWord(step, locale)}
                {isCurrent ? <span className="sr-only"> ({t("story.chart.level.thisField")})</span> : null}
                {isCurrent ? (
                  <svg aria-hidden="true" width={10} height={10} viewBox="0 0 10 10" className="shrink-0">
                    <circle cx={5} cy={5} r={4} fill={RISK_COLOR[level]} stroke="var(--color-paper)" strokeWidth={1.5} />
                  </svg>
                ) : null}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="mt-5">
        <p className="font-mono text-[12px] uppercase leading-none tracking-[0.06em] text-muted">{t("story.chart.level.setsRating")}</p>
        {reasons.length > 0 ? (
          <dl className="mt-3 border-t border-line">
            {reasons.map((r, i) => {
              const { figure, rest } = splitFigure(r.value);
              return (
                <div key={`${r.label}-${i}`} className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 border-b border-line py-2.5 sm:grid-cols-[7.25rem_minmax(0,1fr)] sm:gap-x-4">
                  <dt className="text-[14px] leading-snug text-loam-2">{r.label}</dt>
                  <dd className="min-w-0 text-[14px] leading-snug text-loam [overflow-wrap:anywhere]">
                    {figure ? (
                      <>
                        <span className="figure text-[15px] font-medium">{figure}</span>
                        <span className="text-loam-2">{rest}</span>
                      </>
                    ) : (
                      <span className="text-loam-2">{rest}</span>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        ) : (
          <p className="mt-1.5 text-[14px] text-muted">{t("story.chart.level.noReasons")}</p>
        )}
      </div>
    </div>
  );
}
