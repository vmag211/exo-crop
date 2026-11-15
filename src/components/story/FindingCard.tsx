// One finding on the field story, set like a figure in a report: an eyebrow with the finding's
// name and its risk word, the plain headline, a small chart picked by chart.kind, the confidence in
// words, a "What does this mean?" toggle and the sources. Server component: no hooks.
// Every chart checks its own data and shows "Not enough data" with the reason when it cannot draw.
// `units` says how the frost threshold is written (°F for a US field, °C elsewhere); the other charts
// show the unit their data states.

import { CARD_CLASS } from "@/components/shared/Card";
import type { UnitSystem } from "@/components/shared/fieldMeta";
import { Icon, type IconName } from "@/components/shared/Icon";
import { RiskLevel } from "@/components/shared/RiskLevel";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import { FrostChart } from "@/components/story/charts/FrostChart";
import { LevelChart } from "@/components/story/charts/LevelChart";
import { LineChart } from "@/components/story/charts/LineChart";
import { MonthlyBarsChart } from "@/components/story/charts/MonthlyBarsChart";
import { MonthsChart } from "@/components/story/charts/MonthsChart";
import { DAYS_IN_YEAR, parseDateRange } from "@/components/story/charts/guards";
import { ChartEmpty } from "@/components/story/charts/parts";
import type { Finding, FindingId, Glossary } from "@/lib/types";

export type FindingCardProps = {
  finding: Finding;
  glossary: Glossary;
  /** How temperatures are shown. Default "us". */
  units?: UnitSystem;
};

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

/** The round icon badge for a finding topic. */
export function FindingTopicIcon({ id }: { id: FindingId }) {
  const topic = TOPICS[id];
  if (!topic) return null;
  return (
    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-teal-soft text-teal">
      {topic.icon === "snowflake" ? <SnowflakeIcon /> : <Icon name={topic.icon} />}
    </span>
  );
}

/** The eyebrow of a finding card: a small teal icon and the finding's name in capitals. Shared with the missing-finding card. */
export function FindingEyebrow({ id }: { id: FindingId }) {
  const topic = TOPICS[id];
  if (!topic) return <span />;
  return (
    <p className="eyebrow flex items-center gap-2">
      {topic.icon === "snowflake" ? <SnowflakeIcon size={16} /> : <Icon name={topic.icon} size={16} />}
      {topic.label}
    </p>
  );
}

function FindingChart({ finding, units }: { finding: Finding; units: UnitSystem }) {
  const chart = finding.chart;
  if (typeof chart !== "object" || chart === null) return <ChartEmpty reason="This finding has no chart data on file." />;
  const { kind, data } = chart;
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
      return <ChartEmpty reason="This finding comes with a kind of chart the site cannot draw yet." />;
  }
}

/** True when the frost finding's own data says frost never occurs here: every day of the year is frost-free. */
function neverFrosts(finding: Finding): boolean {
  const chart = finding.chart;
  if (typeof chart !== "object" || chart === null || chart.kind !== "dateRange") return false;
  const parsed = parseDateRange(chart.data);
  return parsed.ok && parsed.data.frostFreeDays === DAYS_IN_YEAR;
}

const CONFIDENCE: Record<Finding["confidence"], { word: string; filled: number; hint?: string }> = {
  high: { word: "High confidence", filled: 3 },
  medium: { word: "Medium confidence", filled: 2 },
  low: { word: "Low confidence", filled: 1, hint: "Treat this as a rough guide." },
};

/** Confidence in words, with three small dots as a second cue (never the only one). */
function Confidence({ level }: { level: Finding["confidence"] }) {
  const entry = Object.prototype.hasOwnProperty.call(CONFIDENCE, level) ? CONFIDENCE[level] : null;
  if (!entry) return null;
  return (
    <p className="flex items-center gap-2 text-caption text-muted">
      <span aria-hidden="true" className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <span key={i} className={`size-1.5 rounded-full ${i < entry.filled ? "bg-teal" : "bg-line"}`} />
        ))}
      </span>
      <span>
        <span className="font-medium text-loam-2">{entry.word}</span>
        {entry.hint ? `. ${entry.hint}` : null}
      </span>
    </p>
  );
}

export function FindingCard({ finding, glossary, units = "us" }: FindingCardProps) {
  const headingId = `finding-${finding.id}-title`;
  const sources = Array.isArray(finding.sources) ? finding.sources : [];

  // The article carries the anchor the "At a glance" tiles link to (#finding-<id>).
  return (
    <article
      id={`finding-${finding.id}`}
      aria-labelledby={headingId}
      className={`${CARD_CLASS} flex h-full scroll-mt-36 flex-col p-5 sm:p-6 lg:scroll-mt-24`}
    >
      <div className="flex min-h-7 items-center justify-between gap-3">
        <FindingEyebrow id={finding.id} />
        {neverFrosts(finding) ? (
          // Frost never happens here (365 frost-free days), and the headline says heat is the risk.
          // A green "Low risk" pill beside that would read as the whole verdict, so it says what is true.
          <span className="inline-flex h-7 items-center rounded-full border border-line bg-paper px-3 text-[13px] font-medium text-loam-2">
            No frost
          </span>
        ) : finding.level ? (
          <RiskLevel level={finding.level} />
        ) : null}
      </div>

      <h3 id={headingId} className="mt-3 max-w-[34em] text-h4 font-medium [text-wrap:pretty]">
        {finding.headline}
      </h3>

      <div className="mt-5">
        <FindingChart finding={finding} units={units} />
      </div>

      <div className="mt-5 flex flex-col gap-3">
        <Confidence level={finding.confidence} />
        <WhatDoesThisMean glossary={glossary} glossaryKey={finding.glossaryKey} />
      </div>

      <div className="mt-auto pt-5">
        <SourceCaption
          sources={sources}
          note={sources.length === 0 ? "No source is listed for this finding." : undefined}
          className="border-t border-line pt-3"
        />
      </div>
    </article>
  );
}
