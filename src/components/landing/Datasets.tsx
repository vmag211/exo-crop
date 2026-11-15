// Landing section "The data": the NASA datasets behind every number, as a 3-column grid of white cards,
// then one compact line for the USDA and other sources.
//
// Truth rule: names, years and resolutions are not written here. The list comes from the shared
// catalogue (src/components/data-page/catalog.ts) and buildRegistry(fields), which reads the Source
// objects cited in the field files. A card shows years and resolution only when a field file cites
// that dataset (`fromData`), and only the values its Source object actually has: a missing value is
// left out, never guessed. The catalogue's own notes are never shown as if they were measurements.

import Link from "next/link";

import { CATALOG } from "@/components/data-page/catalog";
import { buildRegistry, tidyYears, type ResolvedDataset, type YearSpan } from "@/components/data-page/registry";
import { CARD_CLASS } from "@/components/shared/Card";
import { Icon } from "@/components/shared/Icon";
import type { LoadedField } from "@/lib/content";

type YearAxis = { min: number; max: number };

/** Catalogue entries the site itself uses (the globe picture, address search): no number comes from them. */
const SITE_ONLY: ReadonlySet<string> = new Set(CATALOG.filter((entry) => entry.scope === "site").map((entry) => entry.key));

const LIST = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

/** Years a record covers on the grid's shared scale. Decorative: the years are printed under it. */
function CoverageBar({ span, axis }: { span: YearSpan; axis: YearAxis }) {
  const years = axis.max - axis.min + 1;
  const start = Math.max(span.start, axis.min);
  const end = Math.min(span.end ?? axis.max, axis.max);
  if (end < start) return null;
  const left = ((start - axis.min) / years) * 100;
  const width = ((end - start + 1) / years) * 100;
  return (
    <span aria-hidden="true" className="relative block h-1.5 w-full overflow-hidden rounded-full bg-line">
      <span className="absolute inset-y-0 min-w-1.5 rounded-full bg-teal" style={{ left: `${left}%`, width: `${width}%` }} />
    </span>
  );
}

function MetaItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[12px] leading-4 text-muted">{label}</dt>
      <dd className="figure mt-0.5 text-[14px] leading-5 text-loam">{value}</dd>
    </div>
  );
}

function DatasetCard({
  item,
  axis,
  anyFields,
}: {
  item: ResolvedDataset;
  axis: YearAxis | null;
  /** False when no field file was passed: then no card has a Source to read, so none shows a meta row. */
  anyFields: boolean;
}) {
  // Years and resolution come only from a Source object cited in a field file, never from the catalogue.
  const years = item.fromData && item.source.years ? tidyYears(item.source.years) : null;
  const resolution = item.fromData && item.source.resolution ? item.source.resolution : null;
  const bar = item.fromData && item.span && axis ? <CoverageBar span={item.span} axis={axis} /> : null;
  return (
    <li className={`${CARD_CLASS} flex flex-col p-6`}>
      <h3 className="font-display text-[20px] font-semibold leading-tight tracking-[-0.02em] text-loam">{item.short}</h3>
      <p className="mt-1 text-[14px] text-muted">{item.kind}</p>
      <p className="mt-4 text-[15px] leading-relaxed text-loam-2">{item.measures}</p>
      {years || resolution ? (
        <div className="mt-auto pt-6">
          {bar}
          <dl className={`flex flex-wrap gap-x-8 gap-y-2 ${bar ? "mt-3" : ""}`}>
            {years ? <MetaItem label="Years" value={years} /> : null}
            {resolution ? <MetaItem label="Resolution" value={resolution} /> : null}
          </dl>
        </div>
      ) : anyFields && !item.fromData ? (
        <p className="mt-auto pt-6 text-[13px] leading-snug text-muted">Not yet cited in an example field.</p>
      ) : null}
    </li>
  );
}

export function DatasetsSection({ fields }: { fields: readonly LoadedField[] }) {
  const registry = buildRegistry(fields);
  const anyFields = fields.length > 0;

  // The NASA grid is the evidence behind the numbers. The globe picture is NASA too, but no number comes from it.
  const nasa = registry.groups.nasa.filter((d) => !SITE_ONLY.has(d.key));
  const others = [...registry.groups.usda, ...registry.groups.other].map((d) => d.short);
  const picture = registry.groups.nasa.find((d) => d.key === "blue-marble");

  const axis = registry.axis;
  const barsShown = axis !== null && nasa.some((d) => d.fromData && d.span);
  const metaShown = nasa.some((d) => d.fromData && (d.source.years || d.source.resolution));
  // The years and resolutions in the pipeline's sample files are placeholders: say so, as /data does.
  const sampleData = metaShown && fields.some((f) => f._meta?.mock === true);

  return (
    <section id="datasets" aria-labelledby="datasets-heading" className="scroll-mt-20 py-24">
      <div className="mx-auto w-full max-w-[1280px] px-10">
        <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-teal">The data</p>
        <h2
          id="datasets-heading"
          className="mt-3 max-w-[22ch] font-display text-[40px] font-semibold leading-[1.06] tracking-[-0.03em] text-loam"
        >
          NASA datasets behind every number
        </h2>
        <p className="mt-4 max-w-[62ch] text-[18px] leading-relaxed text-loam-2">
          Each figure on the site names its dataset, the years it covers and how much ground one reading covers, so you
          can see how far to trust it for your field.
        </p>

        <ul aria-label="NASA datasets" className="mt-12 grid grid-cols-3 gap-6">
          {nasa.map((item) => (
            <DatasetCard key={item.key} item={item} axis={axis} anyFields={anyFields} />
          ))}
        </ul>

        {barsShown || sampleData ? (
          <div className="mt-5 space-y-2 text-[13px] leading-snug text-muted">
            {barsShown && axis ? (
              <p>
                The bars show the years each record covers, on one scale from <span className="figure">{axis.min}</span>{" "}
                to <span className="figure">{axis.max}</span>.
              </p>
            ) : null}
            {sampleData ? (
              <p className="flex items-start gap-2">
                <Icon name="info" size={16} className="mt-px" />
                <span>
                  Dataset names are real. Years and resolutions are sample values until the final data run is
                  confirmed.
                </span>
              </p>
            ) : null}
          </div>
        ) : null}

        {others.length > 0 ? (
          <p className="mt-10 max-w-[96ch] border-t border-line pt-6 text-[16px] leading-relaxed text-loam-2">
            <span className="font-medium text-loam">USDA and other sources:</span> {LIST.format(others)}.
            {picture ? ` The globe is NASA's ${picture.short} picture: no number comes from it.` : null}
          </p>
        ) : null}

        <Link
          href="/data"
          className="group mt-8 inline-flex items-center gap-2 rounded-sm text-[16px] font-medium text-teal underline decoration-teal/40 underline-offset-4 transition-colors duration-150 hover:decoration-teal"
        >
          See every dataset and its limits
          <Icon name="arrowRight" className="transition-transform duration-150 group-hover:translate-x-0.5" />
        </Link>
      </div>
    </section>
  );
}
