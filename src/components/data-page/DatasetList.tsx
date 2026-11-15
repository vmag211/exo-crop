// The dataset list on /data: one white card per dataset with what it measures, how Exo Crop uses it,
// its resolution, the years it covers and where it shows up. The thin teal bar under "Years" sits on one
// shared scale (printed above the list), so the cards read together as a timeline.

import type { ReactNode } from "react";

import type { DatasetSource } from "@/components/data-page/catalog";
import { COVERAGE } from "@/components/data-page/coverage";
import { tidyYears, type Reference, type ResolvedDataset, type YearSpan } from "@/components/data-page/registry";
import { Chip } from "@/components/shared/Chip";
import { Icon } from "@/components/shared/Icon";

export type YearAxis = { min: number; max: number };

const CARD_GRID = "grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_236px]";
/** Small sentence-case label above a fact. */
const LABEL = "text-caption font-medium text-muted";

/** A bare number with its unit ("30 m", "0.1°") or a bare year range ("2000–2025"): set in the figure face. Anything with words in it is prose. */
const BARE_FIGURE = /^~?\d[\d.,]*(?:\s?(?:km|m|°))?$|^(?:19|20)\d{2}(?:[–-](?:(?:19|20)\d{2}|present))?$/;

/** A resolution or years cell: figures stay in the figure face, a sentence ("9 km, 3-hourly (daily mean)") reads in the body face. */
function FactText({ text }: { text: string }) {
  return BARE_FIGURE.test(text) ? <span className="figure">{text}</span> : <span>{text}</span>;
}

/** "NASA SMAP L4 ..." without doubling a provider the dataset name already starts with. */
export function sourceName(source: DatasetSource): string {
  return source.dataset.startsWith(source.provider) ? source.dataset : `${source.provider} ${source.dataset}`;
}

export function ExternalLink({
  href,
  children,
  className = "",
  tone = "default",
}: {
  href: string;
  children: ReactNode;
  className?: string;
  /** `inverse` for a link on a dark teal section: white, with a white hover. */
  tone?: "default" | "inverse";
}) {
  const hover =
    tone === "inverse"
      ? "decoration-paper/40 hover:text-paper hover:decoration-paper"
      : "decoration-line hover:text-teal hover:decoration-teal";
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={`rounded-sm underline decoration-1 underline-offset-[3px] transition-colors duration-150 ${hover} ${className}`}
    >
      {children}
      <Icon name="external" size={16} className="ml-1 inline-block align-[-3px]" />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** Years covered, drawn on the list's shared scale. Decorative: the years are printed beside it. */
function CoverageTrack({ span, axis }: { span: YearSpan; axis: YearAxis }) {
  const years = axis.max - axis.min + 1;
  const end = Math.min(span.end ?? axis.max, axis.max);
  const start = Math.max(span.start, axis.min);
  if (end < axis.min || start > axis.max) return null;
  const left = ((start - axis.min) / years) * 100;
  const width = ((end - start + 1) / years) * 100;
  // A record that starts before the scale does is cut off at the left edge: a square end says so.
  const cutOff = span.start < axis.min;
  return (
    <span aria-hidden="true" className="relative mt-2.5 block h-2 w-full overflow-hidden rounded-full bg-line">
      <span
        className={`absolute inset-y-0 min-w-1 bg-teal ${cutOff ? "rounded-r-full" : "rounded-full"}`}
        style={{ left: `${left}%`, width: `${width}%` }}
      />
    </span>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="px-5 py-4">
      <dt className={LABEL}>{label}</dt>
      <dd className="mt-1.5 text-small leading-[1.4] text-loam">{children}</dd>
    </div>
  );
}

function NotStated() {
  return <span className="text-muted">Not stated</span>;
}

function DatasetRow({ item, axis }: { item: ResolvedDataset; axis: YearAxis | null }) {
  const { source, live } = item;
  return (
    <li
      id={`dataset-${item.key}`}
      className="scroll-mt-24 overflow-hidden rounded-card border border-line bg-paper shadow-card"
    >
      <div className={CARD_GRID}>
        <div className="min-w-0 p-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h3 className="text-h3">{item.short}</h3>
            <span className="text-small text-muted">{item.kind}</span>
            {live ? (
              <Chip tone={COVERAGE[live.coverage].tone} size="sm">
                Read live: {COVERAGE[live.coverage].label}
              </Chip>
            ) : null}
          </div>
          <p className="mt-2 text-small leading-snug text-loam-2">
            <ExternalLink href={source.url} className="text-loam-2">
              {sourceName(source)}
            </ExternalLink>
          </p>
          {item.variants.length > 0 ? (
            <p className="mt-1 text-small leading-snug text-muted">
              Also cited as{" "}
              {item.variants.map((v, i) => (
                <span key={`${v.dataset}|${v.url}|${v.years ?? ""}|${v.resolution ?? ""}`}>
                  {i > 0 ? "; " : ""}
                  <ExternalLink href={v.url} className="text-muted">
                    {[sourceName(v), v.years ? tidyYears(v.years) : null, v.resolution].filter(Boolean).join(", ")}
                  </ExternalLink>
                </span>
              ))}
              .
            </p>
          ) : null}
          <dl className="mt-5 max-w-[62ch] space-y-4 border-t border-line pt-4">
            <div>
              <dt className={LABEL}>What it measures</dt>
              <dd className="mt-1.5 text-body text-loam">{item.measures}</dd>
            </div>
            <div>
              <dt className={LABEL}>{item.uncited ? "Planned use" : "How Exo Crop uses it"}</dt>
              <dd className="mt-1.5 text-body text-loam-2">
                {item.use}
                {item.credit ? (
                  <>
                    {" "}
                    <ExternalLink href={item.credit.url} className="text-loam-2">
                      {item.credit.text}
                    </ExternalLink>
                    .
                  </>
                ) : null}
              </dd>
            </div>
          </dl>
          {item.uncited ? (
            <p className="mt-4 flex items-start gap-1.5 text-small leading-snug text-loam-2">
              <Icon name="info" size={16} className="mt-0.5" />
              None of the example fields cite this dataset yet, so the name and years are from our own notes.
            </p>
          ) : null}
        </div>
        <dl className="divide-y divide-line border-l border-line bg-cream/50">
          <Fact label="Resolution">
            {source.resolution ? <FactText text={source.resolution} /> : <NotStated />}
          </Fact>
          <Fact label="Years">
            {source.years ? <FactText text={tidyYears(source.years)} /> : <NotStated />}
            {item.span && axis ? <CoverageTrack span={item.span} axis={axis} /> : null}
          </Fact>
          {item.places.length > 0 ? (
            <Fact label="Where you see it">
              <span className="text-small leading-snug text-loam-2">{item.places.join(", ")}</span>
            </Fact>
          ) : null}
        </dl>
      </div>
    </li>
  );
}

export function DatasetList({
  items,
  axis,
  label,
}: {
  items: readonly ResolvedDataset[];
  axis: YearAxis | null;
  /** Accessible name of the list, e.g. "NASA datasets". */
  label: string;
}) {
  const cutOff = axis ? items.filter((d) => d.span && d.span.start < axis.min).map((d) => d.short) : [];
  // Datasets the example fields really cite come first; the ones we only list for now follow. The sort is stable,
  // so the catalogue order holds inside each group.
  const ordered = [...items].sort((a, b) => Number(a.uncited) - Number(b.uncited));
  return (
    <div>
      <div aria-hidden="true" className={`${CARD_GRID} mb-3 items-end text-caption font-medium text-muted`}>
        <span className="px-1">Dataset</span>
        {axis ? (
          <span className="flex items-baseline justify-between px-5">
            <span className="figure">{axis.min}</span>
            <span>Years covered</span>
            <span className="figure">{axis.max}</span>
          </span>
        ) : (
          <span className="px-5">Resolution and years</span>
        )}
      </div>
      <ul aria-label={label} className="space-y-4">
        {ordered.map((item) => (
          <DatasetRow key={item.key} item={item} axis={axis} />
        ))}
      </ul>
      {cutOff.length > 0 && axis ? (
        <p className="mt-4 text-caption text-muted">
          The bars begin at <span className="figure">{axis.min}</span>. {cutOff.join(" and ")} start
          {cutOff.length === 1 ? "s" : ""} earlier, so the bar is cut off at the left edge; the full years are printed
          beside it.
        </p>
      ) : null}
    </div>
  );
}

/** Guides and other references cited in the field files that have no entry of their own. */
export function ReferenceList({ items }: { items: readonly Reference[] }) {
  return (
    <ul
      aria-label="Guides and references"
      className="divide-y divide-line overflow-hidden rounded-card border border-line bg-paper shadow-card"
    >
      {items.map(({ source, places }) => (
        <li key={`${source.dataset}|${source.url}`} className={`${CARD_GRID} items-baseline`}>
          <p className="min-w-0 px-5 py-3.5 text-body leading-snug text-loam">
            <ExternalLink href={source.url}>{sourceName(source)}</ExternalLink>
            {source.years || source.resolution ? (
              <span className="figure ml-2 text-caption text-muted">
                {[source.years ? tidyYears(source.years) : null, source.resolution].filter(Boolean).join(", ")}
              </span>
            ) : null}
          </p>
          <p className="px-5 py-3.5 text-small leading-snug text-loam-2">{places.join(", ")}</p>
        </li>
      ))}
    </ul>
  );
}
