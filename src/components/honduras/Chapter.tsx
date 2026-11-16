// One step of "A year in the dry corridor": a mono step number, the months it is about, the finding's
// own headline, its risk word, and the chart with its sources. Charts are the same ones the field
// story uses (src/components/story/charts); each draws "Not enough data" itself when its numbers are
// unusable. A finding that is missing altogether shows NotEnoughData. Server-safe.

import { describeMonths, type MonthMark } from "@/components/honduras/findingMonths";
import { CARD_CLASS } from "@/components/shared/Card";
import { Chip } from "@/components/shared/Chip";
import { fieldInfo, type UnitSystem } from "@/components/shared/fieldMeta";
import { NotEnoughData } from "@/components/shared/NotEnoughData";
import { RiskLevel } from "@/components/shared/RiskLevel";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import { LevelChart } from "@/components/story/charts/LevelChart";
import { LineChart } from "@/components/story/charts/LineChart";
import { MonthlyBarsChart } from "@/components/story/charts/MonthlyBarsChart";
import { MonthsChart } from "@/components/story/charts/MonthsChart";
import { FrostChart } from "@/components/story/charts/FrostChart";
import { ChartEmpty } from "@/components/story/charts/parts";
import type { LoadedField } from "@/lib/content";
import { getLocale, getT } from "@/lib/i18n/server";
import type { MessageKey } from "@/lib/i18n/translate";
import type { Finding, FindingId, Glossary } from "@/lib/types";

/** Short topic names for the small label over each headline (message keys). */
export const TOPIC: Record<FindingId, MessageKey> = {
  "bare-months": "honduras.topic.bare-months",
  erosion: "honduras.topic.erosion",
  "risky-seasons": "honduras.topic.risky-seasons",
  "water-trend": "honduras.topic.water-trend",
  frost: "honduras.topic.frost",
};

const CONFIDENCE_KEY = {
  high: "honduras.chapter.confidence.high",
  medium: "honduras.chapter.confidence.medium",
  low: "honduras.chapter.confidence.low",
} as const satisfies Record<string, MessageKey>;

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * True for the heat-and-frost finding of a site where frost never happens (365 frost-free days in
 * the chart's own numbers). The risk pill would read "Low risk" under a headline that says heat is
 * the risk, so these chapters show "No frost" instead.
 */
function isFrostFree(id: FindingId, finding: Finding): boolean {
  if (id !== "frost") return false;
  const data: unknown = finding.chart?.data;
  return typeof data === "object" && data !== null && "frostFreeDays" in data && data.frostFreeDays === 365;
}

async function FindingChart({ finding, units }: { finding: Finding; units: UnitSystem }) {
  const t = await getT();
  const { kind, data } = finding.chart;
  switch (kind) {
    case "months":
      return <MonthsChart data={data} />;
    case "monthlyBars":
      return <MonthlyBarsChart data={data} />;
    case "line":
      return <LineChart data={data} />;
    case "level":
      return <LevelChart data={data} />;
    case "dateRange":
      return <FrostChart data={data} units={units} />;
    default:
      return <ChartEmpty reason={t("honduras.chapter.unknownChart")} />;
  }
}

export async function Chapter({
  step,
  total,
  id,
  anchor,
  finding,
  marks,
  field,
  glossary,
}: {
  step: number;
  /** How many steps the story has, for screen readers ("Step 1 of 5"). */
  total: number;
  id: FindingId;
  anchor: string;
  /** Null when the field file has no finding of this kind. */
  finding: Finding | null;
  marks: MonthMark | null;
  field: LoadedField;
  glossary: Glossary;
}) {
  const locale = await getLocale();
  const t = await getT();
  const headingId = `${anchor}-title`;
  const months = marks ? describeMonths(marks.months, locale) : "";

  return (
    <article
      id={anchor}
      aria-labelledby={headingId}
      className="grid scroll-mt-24 grid-cols-1 items-start gap-8 border-t border-line py-10 first:border-t-0 first:pt-2 md:py-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14"
    >
      <div>
        <p className="figure text-[clamp(2.25rem,1.4rem+3.6vw,3.5rem)] font-medium leading-none tracking-[-0.04em] text-teal">
          <span className="sr-only">{t("honduras.chapter.step")} </span>
          {pad(step)}
          <span className="sr-only"> {t("honduras.chapter.ofTotal", { total })}</span>
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className="eyebrow">{t(TOPIC[id])}</span>
          {months ? (
            <Chip tone="soft" icon="calendar" size="sm">
              {months}
            </Chip>
          ) : null}
        </div>

        {finding ? (
          <>
            <h3 id={headingId} className="mt-4 max-w-[34em] text-h4 font-medium [text-wrap:pretty]">
              {finding.headline}
            </h3>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
              {isFrostFree(id, finding) ? (
                <Chip>{t("honduras.chapter.noFrost")}</Chip>
              ) : finding.level ? (
                <RiskLevel level={finding.level} />
              ) : null}
              {finding.confidence in CONFIDENCE_KEY ? (
                <span className="text-small text-loam-2">
                  {t("honduras.chapter.confidence")}{" "}
                  <span className="font-medium text-loam">{t(CONFIDENCE_KEY[finding.confidence])}</span>
                </span>
              ) : null}
            </div>
            <WhatDoesThisMean glossary={glossary} glossaryKey={finding.glossaryKey} className="mt-5" />
          </>
        ) : (
          <h3 id={headingId} className="mt-4 text-h3">
            {t("honduras.chapter.nothing", { topic: t(TOPIC[id]) })}
          </h3>
        )}
      </div>

      <div className="min-w-0">
        {finding ? (
          <div className={`${CARD_CLASS} p-5 sm:p-6`}>
            <FindingChart finding={finding} units={fieldInfo(field).units} />
            <SourceCaption sources={Array.isArray(finding.sources) ? finding.sources : []} className="mt-5 border-t border-line pt-3" />
          </div>
        ) : (
          <NotEnoughData field={field} part={id} />
        )}
      </div>
    </article>
  );
}
