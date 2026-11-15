// The ruled dataset list on /data: one row per dataset with what it measures, how Exo Crop uses
// it, its resolution, the years it covers and where it shows up. The thin bar under "Years" sits
// on one shared scale (printed in the list header), so the rows read together as a timeline.

import type { ReactNode } from "react";

import type { DatasetSource } from "@/components/data-page/catalog";
import { tidyYears, type Reference, type ResolvedDataset, type YearSpan } from "@/components/data-page/registry";
import { Icon } from "@/components/shared/Icon";

export type YearAxis = { min: number; max: number };

const ROW_GRID = "grid grid-cols-[minmax(0,1fr)_200px] gap-x-8";

/** "NASA SMAP L4 ..." without doubling a provider the dataset name already starts with. */
export function sourceName(source: DatasetSource): string {
  return source.dataset.startsWith(source.provider) ? source.dataset : `${source.provider} ${source.dataset}`;
}

export function ExternalLink({
  href,
  children,
  className = "",
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={`rounded-sm underline decoration-line decoration-1 underline-offset-[3px] transition-colors duration-150 hover:text-field-green hover:decoration-field-green ${className}`}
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
    <span aria-hidden="true" className="relative mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-line">
      <span
        className={`absolute inset-y-0 min-w-1 bg-field-green ${cutOff ? "rounded-r-full" : "rounded-full"}`}
        style={{ left: `${left}%`, width: `${width}%` }}
      />
    </span>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[13px] leading-5 text-muted">{label}</dt>
      <dd className="text-base leading-[1.4] text-loam">{children}</dd>
    </div>
  );
}

function NotStated() {
  return <span className="font-sans text-muted">Not stated</span>;
}

function DatasetRow({ item, axis }: { item: ResolvedDataset; axis: YearAxis | null }) {
  const { source } = item;
  return (
    <li id={`dataset-${item.key}`} className={`${ROW_GRID} scroll-mt-24 py-6`}>
      <div className="min-w-0">
        <h3 className="flex flex-wrap items-baseline gap-x-2.5 text-[21px]">
          {item.short}
          <span className="font-sans text-[15px] font-normal tracking-normal text-muted">{item.kind}</span>
        </h3>
        <p className="mt-1 text-[14px] leading-snug text-loam-2">
          <ExternalLink href={source.url} className="text-loam-2">
            {sourceName(source)}
          </ExternalLink>
        </p>
        {item.variants.length > 0 ? (
          <p className="mt-1 text-[14px] leading-snug text-muted">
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
        <dl className="mt-3.5 max-w-[62ch] space-y-3 text-base leading-[1.5]">
          <div>
            <dt className="text-[13px] leading-5 text-muted">What it measures</dt>
            <dd className="text-loam">{item.measures}</dd>
          </div>
          <div>
            <dt className="text-[13px] leading-5 text-muted">How Exo Crop uses it</dt>
            <dd className="text-loam-2">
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
          <p className="mt-3 flex items-start gap-1.5 text-[14px] leading-snug text-loam-2">
            <Icon name="info" size={16} className="mt-px" />
            None of the example fields cite this dataset yet, so the name and years are from our own notes.
          </p>
        ) : null}
      </div>
      <dl className="space-y-2.5 pt-1">
        <Fact label="Resolution">
          {source.resolution ? <span className="figure">{source.resolution}</span> : <NotStated />}
        </Fact>
        <Fact label="Years">
          {source.years ? <span className="figure">{tidyYears(source.years)}</span> : <NotStated />}
          {item.span && axis ? <CoverageTrack span={item.span} axis={axis} /> : null}
        </Fact>
        {item.places.length > 0 ? (
          <Fact label="Where you see it">
            <span className="text-[14px] leading-snug text-loam-2">{item.places.join(", ")}</span>
          </Fact>
        ) : null}
      </dl>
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
  return (
    <div>
      <div aria-hidden="true" className={`${ROW_GRID} items-end border-b border-line pb-2 text-[13px] text-muted`}>
        <span>Dataset</span>
        {axis ? (
          <span className="flex items-baseline justify-between">
            <span className="figure">{axis.min}</span>
            <span>years covered</span>
            <span className="figure">{axis.max}</span>
          </span>
        ) : (
          <span>Resolution and years</span>
        )}
      </div>
      <ul aria-label={label} className="divide-y divide-line border-b border-line">
        {items.map((item) => (
          <DatasetRow key={item.key} item={item} axis={axis} />
        ))}
      </ul>
      {cutOff.length > 0 && axis ? (
        <p className="mt-3 text-[13px] leading-snug text-muted">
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
    <ul aria-label="Guides and references" className="divide-y divide-line border-y border-line">
      {items.map(({ source, places }) => (
        <li key={`${source.dataset}|${source.url}`} className={`${ROW_GRID} items-baseline py-3`}>
          <p className="min-w-0 text-base leading-snug text-loam">
            <ExternalLink href={source.url}>{sourceName(source)}</ExternalLink>
            {source.years || source.resolution ? (
              <span className="figure ml-2 text-[13px] text-muted">
                {[source.years ? tidyYears(source.years) : null, source.resolution].filter(Boolean).join(", ")}
              </span>
            ) : null}
          </p>
          <p className="text-[14px] leading-snug text-loam-2">{places.join(", ")}</p>
        </li>
      ))}
    </ul>
  );
}
