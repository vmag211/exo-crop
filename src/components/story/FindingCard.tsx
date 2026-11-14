// One finding on the field story: topic, level word, the plain headline, a small chart picked by
// chart.kind, a "What does this mean?" toggle and the sources. Server component: no hooks.
// Every chart checks its own data and shows "Not enough data" with the reason when it cannot draw.

import { CARD_CLASS } from "@/components/shared/Card";
import { Icon, type IconName } from "@/components/shared/Icon";
import { RiskLevel } from "@/components/shared/RiskLevel";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import { FrostChart } from "@/components/story/charts/FrostChart";
import { LevelChart } from "@/components/story/charts/LevelChart";
import { LineChart } from "@/components/story/charts/LineChart";
import { MonthlyBarsChart } from "@/components/story/charts/MonthlyBarsChart";
import { MonthsChart } from "@/components/story/charts/MonthsChart";
import { ChartEmpty } from "@/components/story/charts/parts";
import type { Finding, FindingId, Glossary } from "@/lib/types";

export type FindingCardProps = { finding: Finding; glossary: Glossary };

/** A snowflake in the same style as the shared icons: 24 grid, 1.6 stroke, round caps. */
function SnowflakeIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.6 12 6.8l2.5-2.2M9.5 19.4 12 17.2l2.5 2.2" />
    </svg>
  );
}

const TOPICS: Record<FindingId, { label: string; icon: IconName | "snowflake" }> = {
  "bare-months": { label: "Bare months", icon: "leaf" },
  "risky-seasons": { label: "Risky seasons", icon: "calendar" },
  "water-trend": { label: "Water trend", icon: "droplet" },
  erosion: { label: "Erosion risk", icon: "layers" },
  frost: { label: "Frost window", icon: "snowflake" },
};

/** The round icon badge for a finding topic. Shared with the "What stands out" row. */
export function FindingTopicIcon({ id }: { id: FindingId }) {
  const topic = TOPICS[id];
  if (!topic) return null;
  return (
    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sage-soft text-field-green">
      {topic.icon === "snowflake" ? <SnowflakeIcon /> : <Icon name={topic.icon} />}
    </span>
  );
}

function FindingChart({ finding }: { finding: Finding }) {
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
      return <FrostChart data={data} />;
    default:
      return <ChartEmpty reason="This finding comes with a kind of chart the site cannot draw yet." />;
  }
}

export function FindingCard({ finding, glossary }: FindingCardProps) {
  const topic = TOPICS[finding.id];
  const headingId = `finding-${finding.id}-title`;

  // The article carries the anchor the "What stands out" tiles link to (#finding-<id>).
  return (
    <article
      id={`finding-${finding.id}`}
      aria-labelledby={headingId}
      className={`${CARD_CLASS} flex h-full scroll-mt-24 flex-col p-6`}
    >
      <div className="flex items-center justify-between gap-3">
        {topic ? (
          <p className="flex items-center gap-2.5 text-[14px] font-medium text-loam-2">
            <FindingTopicIcon id={finding.id} />
            {topic.label}
          </p>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          {finding.confidence === "low" ? (
            <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-line px-2.5 text-[13px] text-muted">
              <Icon name="info" size={16} />
              Low confidence
            </span>
          ) : null}
          {finding.level ? <RiskLevel level={finding.level} /> : null}
        </div>
      </div>

      <h3 id={headingId} className="mt-4 text-[20px] leading-[1.25]">
        {finding.headline}
      </h3>

      <div className="mt-5">
        <FindingChart finding={finding} />
      </div>

      <WhatDoesThisMean glossary={glossary} glossaryKey={finding.glossaryKey} className="mt-5" />

      <div className="mt-auto pt-5">
        <SourceCaption sources={finding.sources} className="border-t border-line pt-3" />
      </div>
    </article>
  );
}
