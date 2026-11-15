// Landing section "The data": the NASA data the example fields actually cite, as white cards with the
// years each record covers, then a short plain list of the NASA datasets that are catalogued but not yet
// used in a field, then one compact line for the USDA and other sources.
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
import { intlTag } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { makeT, type TFunction } from "@/lib/i18n/translate";

type YearAxis = { min: number; max: number };

/** Catalogue entries the site itself uses (the globe picture, address search): no number comes from them. */
const SITE_ONLY: ReadonlySet<string> = new Set(CATALOG.filter((entry) => entry.scope === "site").map((entry) => entry.key));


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
  lead,
  t,
}: {
  item: ResolvedDataset;
  axis: YearAxis | null;
  lead: boolean;
  t: TFunction;
}) {
  // Years and resolution come only from a Source object cited in a field file, never from the catalogue.
  const years = item.fromData && item.source.years ? tidyYears(item.source.years) : null;
  const resolution = item.fromData && item.source.resolution ? item.source.resolution : null;
  const bar = item.fromData && item.span && axis ? <CoverageBar span={item.span} axis={axis} /> : null;
  const meta =
    years || resolution ? (
      <>
        {bar}
        <dl className={`flex flex-wrap gap-x-8 gap-y-2 ${bar ? "mt-3" : ""}`}>
          {years ? <MetaItem label={t("landing.datasets.years")} value={years} /> : null}
          {resolution ? <MetaItem label={t("landing.datasets.resolution")} value={resolution} /> : null}
        </dl>
      </>
    ) : null;

  // A single cited dataset reads as the lead: the words on the left, the coverage on the right.
  if (lead) {
    return (
      <li className={`${CARD_CLASS} grid grid-cols-1 items-center gap-6 p-6 md:col-span-2 md:grid-cols-2 md:gap-12 md:p-8`}>
        <div>
          <h3 className="font-display text-[24px] font-semibold leading-tight tracking-[-0.02em] text-loam">{item.short}</h3>
          <p className="mt-1 text-[14px] text-muted">{item.kind}</p>
          <p className="mt-4 max-w-[34em] text-[16px] leading-relaxed text-loam-2">{item.measures}</p>
        </div>
        {meta ? <div>{meta}</div> : null}
      </li>
    );
  }

  return (
    <li className={`${CARD_CLASS} flex flex-col p-6`}>
      <h3 className="font-display text-[20px] font-semibold leading-tight tracking-[-0.02em] text-loam">{item.short}</h3>
      <p className="mt-1 text-[14px] text-muted">{item.kind}</p>
      <p className="mt-4 text-[15px] leading-relaxed text-loam-2">{item.measures}</p>
      {meta ? <div className="mt-auto pt-6">{meta}</div> : null}
    </li>
  );
}

export async function DatasetsSection({ fields }: { fields: readonly LoadedField[] }) {
  const locale = await getLocale();
  const t = makeT(locale);
  const list = new Intl.ListFormat(intlTag(locale), { style: "long", type: "conjunction" });
  const registry = buildRegistry(fields, locale);

  // The NASA grid is the evidence behind the numbers. The globe picture is NASA too, but no number comes from it.
  const nasa = registry.groups.nasa.filter((d) => !SITE_ONLY.has(d.key));
  // Cited: a field file names this dataset, so its years and resolution are real. Planned: catalogued only.
  const cited = nasa.filter((d) => d.fromData);
  const planned = nasa.filter((d) => !d.fromData);
  const others = [...registry.groups.usda, ...registry.groups.other].map((d) => d.short);
  const picture = registry.groups.nasa.find((d) => d.key === "blue-marble");

  const axis = registry.axis;
  // The scale caption only helps when there are bars to compare with each other.
  const barsShown = axis !== null && cited.filter((d) => d.span).length > 1;
  const metaShown = cited.some((d) => d.source.years || d.source.resolution);
  // The years and resolutions in the pipeline's sample files are placeholders: say so, as /data does.
  const sampleData = metaShown && fields.some((f) => f._meta?.mock === true);

  return (
    <section id="datasets" aria-labelledby="datasets-heading" className="scroll-mt-20 py-14 md:py-20">
      <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10">
        <p className="text-[14px] font-medium text-teal">{t("landing.datasets.eyebrow")}</p>
        <h2
          id="datasets-heading"
          className="mt-3 max-w-[22ch] font-display text-[clamp(1.75rem,1.15rem+2.5vw,2.5rem)] font-semibold leading-[1.06] tracking-[-0.03em] text-loam"
        >
          {t("landing.datasets.heading")}
        </h2>
        <p className="mt-4 max-w-[34em] text-[18px] leading-relaxed text-loam-2">
          {t("landing.datasets.lede")}
        </p>

        {cited.length > 0 ? (
          <ul aria-label={t("landing.datasets.citedLabel")} className="mt-10 grid grid-cols-1 gap-4 md:mt-12 md:grid-cols-2 md:gap-6">
            {cited.map((item) => (
              <DatasetCard key={item.key} item={item} axis={axis} lead={cited.length === 1} t={t} />
            ))}
          </ul>
        ) : null}

        {barsShown || sampleData ? (
          <div className="mt-5 space-y-2 text-[13px] leading-snug text-muted">
            {barsShown && axis ? (
              <p>
                {t("landing.datasets.scale.before")} <span className="figure">{axis.min}</span>{" "}
                {t("landing.datasets.scale.middle")} <span className="figure">{axis.max}</span>{t("landing.datasets.scale.after")}
              </p>
            ) : null}
            {sampleData ? (
              <p className="flex items-start gap-2">
                <Icon name="info" size={16} className="mt-px" />
                <span>
                  {t("landing.datasets.sampleNote")}
                </span>
              </p>
            ) : null}
          </div>
        ) : null}

        {planned.length > 0 ? (
          <div className={cited.length > 0 ? "mt-12" : "mt-10"}>
            <h3 id="datasets-planned-heading" className="text-[16px] font-medium text-loam">
              {cited.length > 0 ? t("landing.datasets.plannedAlso") : t("landing.datasets.planned")}
            </h3>
            <ul
              aria-labelledby="datasets-planned-heading"
              className="m-0 mt-4 grid list-none grid-cols-1 gap-x-8 gap-y-4 p-0 sm:grid-cols-2 lg:grid-cols-3"
            >
              {planned.map((item) => (
                <li key={item.key}>
                  <span className="font-medium text-loam">{item.short}</span>
                  <span className="block text-[14px] text-muted">{item.kind}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {others.length > 0 ? (
          <p className="mt-10 max-w-[40em] border-t border-line pt-6 text-[16px] leading-relaxed text-loam-2">
            <span className="font-medium text-loam">{t("landing.datasets.others")}</span> {list.format(others)}.
            {picture ? ` ${t("landing.datasets.globeNote", { name: picture.short })}` : null}
          </p>
        ) : null}

        <Link
          href="/data"
          className="group mt-8 inline-flex items-center gap-2 rounded-sm text-[16px] font-medium text-teal underline decoration-teal/40 underline-offset-4 transition-colors duration-150 hover:decoration-teal"
        >
          {t("landing.datasets.allLink")}
          <Icon name="arrowRight" className="transition-transform duration-150 group-hover:translate-x-0.5" />
        </Link>
      </div>
    </section>
  );
}
