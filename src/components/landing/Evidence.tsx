// Landing, "Evidence": three real figures drawn from one example field (the page passes the showcase
// field, union-corn when it exists). Nothing here is typed in as a result: the crop history, the two
// rotations and their fit scores, the dry-spell months and the water trend all come from the field
// file or from rankStrategies(), and every figure carries the sources the file cites.
//
//   A  What grew here, year by year   (USDA Cropland Data Layer, via the field's crop history)
//   B  Today's rotation next to the top-ranked alternative, on a two-year calendar with the dry-spell strip
//   C  The "risky-seasons" and "water-trend" findings
//
// Server component: no hooks, no state, no dates. The chart components are reused as they are.
// A field with sample values (_meta.mock) says so beside every figure title.

import Link from "next/link";

import { CARD_CLASS } from "@/components/shared/Card";
import { historyParts } from "@/components/shared/crops";
import { CropHistoryStrip } from "@/components/shared/CropHistoryStrip";
import { uniqueSources } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import { fieldHref } from "@/components/shared/nav";
import { RiskLevel } from "@/components/shared/RiskLevel";
import { RotationName } from "@/components/shared/RotationName";
import { drySpellRisk } from "@/components/shared/riskStrip";
import { SEASON_BARS_NOTE, SeasonBars } from "@/components/shared/SeasonBars";
import type { Region } from "@/components/shared/seasons";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { EmptyState } from "@/components/shared/States";
import { LineChart } from "@/components/story/charts/LineChart";
import { MonthlyBarsChart } from "@/components/story/charts/MonthlyBarsChart";
import { FindingTopicIcon } from "@/components/story/FindingCard";
import { cropHistorySource, findingsOf, historyOf, strategiesOf, yearSpan } from "@/components/story/story-data";
import type { LoadedField } from "@/lib/content";
import { DEFAULT_PRIORITIES, rankStrategies, type RankedStrategy } from "@/lib/ranking";
import type { Finding, FindingId, Source } from "@/lib/types";

// ---------------------------------------------------------------------------------------------
// Small helpers

const REGIONS: readonly Region[] = ["piedmont", "choluteca"];

function isRegion(value: unknown): value is Region {
  return typeof value === "string" && (REGIONS as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The season windows to draw with. A live field names its region (on the field or in _meta); a frozen
 * field file has none, so Choluteca is recognised by its id and everything else is the Piedmont.
 */
function regionOf(field: LoadedField): Region {
  const raw: unknown = field;
  if (isRecord(raw)) {
    if (isRegion(raw.region)) return raw.region;
    if (isRecord(raw._meta) && isRegion(raw._meta.region)) return raw._meta.region;
  }
  return field.id === "choluteca" ? "choluteca" : "piedmont";
}

function findingById(field: LoadedField, id: FindingId): Finding | null {
  return findingsOf(field).find((f) => f.id === id) ?? null;
}

function sourcesOf(finding: Finding): Source[] {
  return Array.isArray(finding.sources) ? finding.sources : [];
}

const SAMPLE_PILL_TITLE = "Placeholder values until the pipeline runs; the dataset names and links are real.";

/** Beside every figure title while the field file still holds placeholder values. */
function SampleDataPill() {
  return (
    <span
      title={SAMPLE_PILL_TITLE}
      className="whitespace-nowrap rounded-full border border-line bg-cream px-2.5 py-0.5 text-[12px] font-medium text-loam-2"
    >
      Sample data
    </span>
  );
}

const NOT_ENOUGH = "Not enough data for this field yet.";

/** A figure title (a short phrase) with the sample pill beside it. */
function FigureTitle({ id, children, mock }: { id: string; children: string; mock: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <h3 id={id} className="font-display text-[24px] font-semibold leading-[1.15] tracking-[-0.02em] text-loam">
        {children}
      </h3>
      {mock ? <SampleDataPill /> : null}
    </div>
  );
}

/** A finding's headline is a full sentence, so the topic, the pill and the risk word sit on their own line above it. */
function FindingHead({
  finding,
  id,
  topic,
  mock,
  size,
}: {
  finding: Finding;
  id: string;
  topic: string;
  mock: boolean;
  size: "lg" | "sm";
}) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="flex items-center gap-2.5 text-[14px] font-medium text-loam-2">
          <FindingTopicIcon id={finding.id} />
          {topic}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {mock ? <SampleDataPill /> : null}
          {finding.level ? <RiskLevel level={finding.level} /> : null}
        </div>
      </div>
      <h3
        id={id}
        className={`mt-4 font-display font-semibold tracking-[-0.02em] text-loam ${
          size === "lg" ? "text-[22px] leading-[1.2]" : "text-[18px] leading-[1.25]"
        }`}
      >
        {finding.headline}
      </h3>
    </>
  );
}

function TextLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
      className="group inline-flex items-center gap-1.5 text-[15px] font-medium text-teal underline decoration-teal/30 underline-offset-4 transition-colors hover:decoration-teal"
    >
      {children}
      <Icon name="arrowRight" size={16} className="transition-transform duration-200 group-hover:translate-x-0.5" />
    </Link>
  );
}

// ---------------------------------------------------------------------------------------------
// A: what grew here

function HistoryFigure({ field, mock }: { field: LoadedField; mock: boolean }) {
  const history = historyOf(field);
  const span = yearSpan(history);
  const source = cropHistorySource(field);
  const pipelineNote = field._meta?.cropHistoryNote?.trim();
  const twoCropYears = history.some((h) => historyParts(h.crop).length > 1);

  const captionNotes = [
    twoCropYears ? "A split block is two crops in the same year." : "",
    !source && !pipelineNote ? "We could not find a source for this crop history." : "",
  ].filter(Boolean);

  // With a note from the pipeline the crops may be assumed rather than observed, so say "shown", not "grown".
  const subtitle = span
    ? pipelineNote
      ? `The crop shown for each year, ${span.label}. See the note below.`
      : `The crop grown on this field each year, ${span.label}.`
    : null;

  return (
    <article id="evidence-history" aria-labelledby="evidence-history-title" className={`${CARD_CLASS} col-span-12 p-5 sm:p-8`}>
      <FigureTitle id="evidence-history-title" mock={mock}>
        What grew here, year by year
      </FigureTitle>
      {subtitle ? <p className="mt-1.5 text-[16px] text-loam-2">{subtitle}</p> : null}

      {history.length > 0 ? (
        <>
          <CropHistoryStrip history={history} className="mt-6" />
          {pipelineNote ? <p className="mt-4 text-[14px] leading-snug text-muted">{pipelineNote}</p> : null}
          <SourceCaption
            sources={source ? [source] : []}
            note={captionNotes.length > 0 ? captionNotes.join(" ") : undefined}
            className="mt-5 border-t border-line pt-3"
          />
        </>
      ) : (
        <EmptyState title={NOT_ENOUGH} className="mt-6">
          We have no crop history for this field, so there is no year-by-year strip.
        </EmptyState>
      )}
    </article>
  );
}

// ---------------------------------------------------------------------------------------------
// B: today's rotation and the top-ranked alternative

/** What one row of figure B needs. `fit` is left out when the field file names no current strategy to score. */
type RotationRowData = {
  label: string;
  tone: "today" | "better";
  name: string;
  sequence: readonly string[];
  fit: number | null;
};

function RotationRow({
  row,
  region,
  risk,
  yearLabels,
}: {
  row: RotationRowData;
  region: Region;
  risk: ReturnType<typeof drySpellRisk>;
  yearLabels: boolean;
}) {
  return (
    <div>
      <div className="mb-3 flex items-start justify-between gap-6">
        <div className="min-w-0">
          <p
            className={`inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
              row.tone === "better" ? "bg-teal-soft text-teal" : "border border-line bg-cream text-loam-2"
            }`}
          >
            {row.label}
          </p>
          <p className="mt-2 font-display text-[19px] font-semibold leading-[1.25] tracking-[-0.015em] text-loam">
            <RotationName name={row.name} />
          </p>
        </div>
        {row.fit !== null ? (
          <p className="shrink-0 text-right">
            <span className="figure text-[17px] font-medium text-loam">Fit {row.fit} / 100</span>
            <span className="block text-[12px] text-muted">fit score</span>
          </p>
        ) : null}
      </div>
      <SeasonBars
        sequence={row.sequence}
        region={region}
        size="md"
        yearLabels={yearLabels}
        risk={risk ?? undefined}
      />
    </div>
  );
}

const FIT_NOTE =
  "Fit score: 0 to 100, higher is a better match. Balanced priorities weigh water, soil, erosion, nitrogen, forage and income equally, and assume no irrigation or livestock.";

function RotationFigure({ field, mock }: { field: LoadedField; mock: boolean }) {
  const strategies = strategiesOf(field);
  const ranked: RankedStrategy[] = rankStrategies(strategies, DEFAULT_PRIORITIES);
  const current = ranked.find((s) => s.isCurrent) ?? null;
  // Ranked best first, so the first one that is not the current rotation is the top-ranked alternative.
  const better = ranked.find((s) => !s.isCurrent) ?? null;
  const region = regionOf(field);
  const risk = drySpellRisk(field);

  // No strategy is marked as today's: fall back to the field's own rotation, which has no fit score.
  const fieldSequence = Array.isArray(field.rotation?.sequence) ? field.rotation.sequence : [];
  const fieldLabel = typeof field.rotation?.label === "string" ? field.rotation.label.trim() : "";
  const today: RotationRowData | null = current
    ? { label: "Today", tone: "today", name: current.name, sequence: current.sequence, fit: current.fit }
    : fieldSequence.length > 0
      ? { label: "Today", tone: "today", name: fieldLabel || fieldSequence.join(" → "), sequence: fieldSequence, fit: null }
      : null;

  const betterRow: RotationRowData | null = better
    ? {
        label:
          better.rank === 1
            ? "Ranked first for balanced priorities"
            : `Ranked ${better.rank} of ${ranked.length} for balanced priorities`,
        tone: "better",
        name: better.name,
        sequence: better.sequence,
        fit: better.fit,
      }
    : null;

  const title = !betterRow
    ? "Your rotation on the calendar"
    : current && better && better.fit > current.fit
      ? "Your rotation, and one that fits better"
      : current
        ? "Your rotation, and the closest alternative"
        : "The top-ranked rotation for this field";

  const evidence = better && Array.isArray(better.evidence) ? better.evidence.filter((e) => isRecord(e) && typeof e.text === "string" && e.text.trim() !== "") : [];
  const evidenceSources = evidence.map((e) => e.source).filter((s) => isRecord(s) && typeof s.dataset === "string");
  // The same list the caption prints (one line per source), so the count on the summary matches it.
  const citedSources = uniqueSources(evidenceSources);
  const hasRows = today !== null || betterRow !== null;

  return (
    <article id="evidence-rotation" aria-labelledby="evidence-rotation-title" className={`${CARD_CLASS} col-span-12 flex flex-col p-5 sm:p-8 lg:col-span-7`}>
      <FigureTitle id="evidence-rotation-title" mock={mock}>
        {title}
      </FigureTitle>
      <p className="mt-1.5 text-[16px] text-loam-2">
        Two years on the calendar. The strip under each bar shows the months a dry spell is most common.
      </p>

      {hasRows ? (
        <>
          <div className="mt-7 space-y-9">
            {today ? <RotationRow row={today} region={region} risk={risk} yearLabels /> : null}
            {betterRow ? <RotationRow row={betterRow} region={region} risk={risk} yearLabels={today === null} /> : null}
          </div>

          {!betterRow ? (
            <p className="mt-6 text-[15px] text-muted">There is no alternative rotation on file for this field yet.</p>
          ) : null}

          {better ? (
            <div className="mt-8 border-t border-line pt-6">
              {typeof better.why === "string" && better.why.trim() !== "" ? (
                <p className="text-[16px] leading-relaxed text-loam">{better.why}</p>
              ) : null}
              {evidence.length > 0 ? (
                <ul className="mt-4 space-y-2.5">
                  {evidence.map((e, i) => (
                    <li key={i} className="flex items-start gap-3 text-[15px] leading-snug text-loam-2">
                      <span aria-hidden="true" className="mt-[7px] size-1.5 shrink-0 rounded-full bg-teal" />
                      <span>{e.text}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          <div className="mt-7">
            {current && better ? <p className="mb-2 text-[13px] leading-snug text-muted">{FIT_NOTE}</p> : null}
            <div className="border-t border-line pt-3">
              <p className="text-caption text-muted">{SEASON_BARS_NOTE}</p>
              {citedSources.length > 0 ? (
                <details className="mt-2">
                  <summary className="cursor-pointer text-[13px] text-muted hover:text-teal">
                    Sources ({citedSources.length})
                  </summary>
                  <SourceCaption sources={citedSources} className="mt-2" />
                </details>
              ) : null}
            </div>
            <div className="mt-4">
              <TextLink href={fieldHref(field.id, { view: "compare" })}>Compare all rotations</TextLink>
            </div>
          </div>
        </>
      ) : (
        <EmptyState title={NOT_ENOUGH} className="mt-6">
          This field file lists no rotation, so there is nothing to put on the calendar.
        </EmptyState>
      )}
    </article>
  );
}

// ---------------------------------------------------------------------------------------------
// C: risky seasons and water trend

function ClimateFigure({ field, mock }: { field: LoadedField; mock: boolean }) {
  const risky = findingById(field, "risky-seasons");
  const water = findingById(field, "water-trend");

  // Both findings often cite the same record (NASA POWER): then name it once, at the foot of the card.
  const riskyNames = new Set(risky ? sourcesOf(risky).map((s) => s.dataset) : []);
  const waterNames = new Set(water ? sourcesOf(water).map((s) => s.dataset) : []);
  const sharedSources =
    risky !== null &&
    water !== null &&
    riskyNames.size > 0 &&
    riskyNames.size === waterNames.size &&
    [...riskyNames].every((name) => waterNames.has(name));

  return (
    <div className={`${CARD_CLASS} col-span-12 flex flex-col p-5 sm:p-8 lg:col-span-5`}>
      <article aria-labelledby="evidence-risky-title">
        {risky ? (
          <>
            <FindingHead finding={risky} id="evidence-risky-title" topic="Risky seasons" mock={mock} size="lg" />
            <div className="mt-5">
              <MonthlyBarsChart data={risky.chart?.data} />
            </div>
            {sharedSources ? null : (
              <SourceCaption sources={sourcesOf(risky)} className="mt-5 border-t border-line pt-3" />
            )}
          </>
        ) : (
          <>
            <FigureTitle id="evidence-risky-title" mock={mock}>
              Risky seasons
            </FigureTitle>
            <EmptyState title={NOT_ENOUGH} className="mt-5">
              This field file has no record of which months bring dry spells and heat.
            </EmptyState>
          </>
        )}
      </article>

      <article aria-labelledby="evidence-water-title" className="mt-9 border-t border-line pt-8">
        {water ? (
          <>
            <FindingHead finding={water} id="evidence-water-title" topic="Water trend" mock={mock} size="sm" />
            <div className="mt-4">
              <LineChart data={water.chart?.data} />
            </div>
            {sharedSources ? null : (
              <SourceCaption sources={sourcesOf(water)} className="mt-5 border-t border-line pt-3" />
            )}
          </>
        ) : (
          <>
            <FigureTitle id="evidence-water-title" mock={mock}>
              Water trend
            </FigureTitle>
            <EmptyState title={NOT_ENOUGH} className="mt-5">
              This field file has no record of how rain and soil water have changed over the years.
            </EmptyState>
          </>
        )}
      </article>

      {sharedSources ? (
        <SourceCaption sources={[...sourcesOf(risky), ...sourcesOf(water)]} className="mt-8 border-t border-line pt-3" />
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

/**
 * The years the figures below actually cover: the crop history years plus the years of the water
 * trend's chart points. Nothing is assumed, so the eyebrow never claims more than the file holds.
 */
function evidenceYears(field: LoadedField): { first: number; last: number } | null {
  const years: number[] = historyOf(field).map((h) => h.year);
  const water = findingsOf(field).find((f) => f.id === "water-trend");
  const data: unknown = water?.chart?.data;
  if (isRecord(data) && Array.isArray(data.points)) {
    for (const p of data.points as unknown[]) {
      if (!isRecord(p)) continue;
      const year = typeof p.year === "number" ? p.year : p.x;
      if (typeof year === "number" && Number.isInteger(year)) years.push(year);
    }
  }
  if (years.length === 0) return null;
  return { first: Math.min(...years), last: Math.max(...years) };
}

export function EvidenceSection({ field }: { field: LoadedField | null }) {
  if (!field) return null;
  const mock = field._meta?.mock === true;
  const covered = evidenceYears(field);
  const eyebrow =
    covered && covered.first !== covered.last ? `One field, ${covered.first}–${covered.last}` : "One field, year by year";

  return (
    <section id="evidence" aria-labelledby="evidence-heading" className="scroll-mt-20 py-14 md:py-20">
      <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10">
        <p className="text-[14px] font-medium text-teal">{eyebrow}</p>
        <h2
          id="evidence-heading"
          className="mt-3 max-w-[22ch] font-display text-[clamp(1.75rem,1.15rem+2.5vw,2.5rem)] font-semibold leading-[1.06] tracking-[-0.03em] text-loam"
        >
          What 25 years of records say about one field
        </h2>
        <p className="mt-4 max-w-[34em] text-[18px] leading-relaxed text-loam-2">
          Here is a field in {field.county}, as NASA and USDA data see it: the crops it has grown, when dry spells
          hit, how its water is changing, and how today&apos;s rotation compares with the alternatives.{" "}
          <TextLink href={fieldHref(field.id, { fromWelcome: true })}>Open this field</TextLink>
        </p>

        <div className="mt-10 grid grid-cols-12 items-start gap-4 md:mt-12 md:gap-6">
          <HistoryFigure field={field} mock={mock} />
          <RotationFigure field={field} mock={mock} />
          <ClimateFigure field={field} mock={mock} />
        </div>
      </div>
    </section>
  );
}
