// Erosion risk: the level as a three-step gauge (low, medium and high all labelled, steps up to the
// current level filled in its colour), then the reasons as a ruled list: label, then the value with
// its number set as a figure.

import { RISK_COLOR } from "@/components/shared/RiskLevel";
import { RISK_WORD } from "@/components/shared/format";
import { ChartEmpty, ChartSubtitle } from "@/components/story/charts/parts";
import { parseLevel } from "@/components/story/charts/guards";
import type { RiskLevel } from "@/lib/types";

const STEPS: readonly RiskLevel[] = ["low", "medium", "high"];

/** "6% average" -> { figure: "6%", rest: " average" }. Text with no leading number has no figure. */
function splitFigure(value: string): { figure: string | null; rest: string } {
  const m = /^([+\-−]?\d[\d.,]*(?:\s?(?:%|°[CF]))?)(?=\s|$)([\s\S]*)$/.exec(value.trim());
  return m ? { figure: m[1], rest: m[2] } : { figure: null, rest: value.trim() };
}

export function LevelChart({ data }: { data: unknown }) {
  const parsed = parseLevel(data);
  if (!parsed.ok) return <ChartEmpty reason={parsed.reason} />;
  const { level, reasons } = parsed.data;
  const current = STEPS.indexOf(level);

  return (
    <div>
      <ChartSubtitle>Risk level, in three steps</ChartSubtitle>

      <ol className="mt-3 grid grid-cols-3 gap-1.5" aria-label={`Risk level: ${RISK_WORD[level].toLowerCase()}, on a scale of low, medium, high`}>
        {STEPS.map((step, i) => {
          const isCurrent = i === current;
          return (
            <li key={step}>
              <span
                aria-hidden="true"
                className="block h-3 rounded-full"
                style={{ background: isCurrent ? RISK_COLOR[step] : `color-mix(in srgb, ${RISK_COLOR[step]} 26%, var(--color-paper))` }}
              />
              <span
                className={`mt-2 flex items-center gap-1.5 text-[14px] leading-none ${
                  isCurrent ? "font-medium text-loam" : "text-muted"
                }`}
              >
                {RISK_WORD[step]}
                {isCurrent ? <span className="sr-only"> (this field)</span> : null}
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
        <p className="text-[13px] font-medium text-loam-2">What sets this rating</p>
        {reasons.length > 0 ? (
          <dl className="mt-2 border-t border-line">
            {reasons.map((r, i) => {
              const { figure, rest } = splitFigure(r.value);
              return (
                <div key={`${r.label}-${i}`} className="grid grid-cols-[7.25rem_1fr] gap-x-4 border-b border-line py-2.5">
                  <dt className="text-[14px] leading-snug text-loam-2">{r.label}</dt>
                  <dd className="text-[14px] leading-snug text-loam">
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
          <p className="mt-1.5 text-[14px] text-muted">No reasons are listed for this rating in the field file.</p>
        )}
      </div>
    </div>
  );
}
