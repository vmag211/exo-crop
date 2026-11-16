// "What we read live, and where it works": one row for every public service the app's server asks when
// someone searches for a place. The rows come from the `live` blocks in catalog.ts, in the order of
// LIVE_SERVICE_KEYS, so this table and the dataset cards cannot disagree. This page lists the services:
// it never calls them. From the `lg` breakpoint it is a table; below that each service is a stacked
// card (a four-column table does not fit a phone or a tablet held upright).

import { LIVE_SERVICE_KEYS, type LiveInfo } from "@/components/data-page/catalog";
import { COVERAGE_TONE, coverageLabel } from "@/components/data-page/coverage";
import { ExternalLink } from "@/components/data-page/DatasetList";
import type { ResolvedDataset } from "@/components/data-page/registry";
import { Chip } from "@/components/shared/Chip";
import { EmptyState } from "@/components/shared/States";
import { getLocale, getT } from "@/lib/i18n/server";

const TH = "px-5 py-3 text-caption font-medium text-muted";
/** Small sentence-case label above a fact in the stacked cards. */
const LABEL = "text-caption font-medium text-muted";

type Row = { dataset: ResolvedDataset; live: LiveInfo };

/** "https://power.larc.nasa.gov/api/temporal/daily/point" -> host and path. Falls back to the raw text. */
function splitEndpoint(endpoint: string): { host: string; path: string } {
  try {
    const url = new URL(endpoint);
    return { host: url.host, path: url.pathname === "/" ? "" : url.pathname };
  } catch {
    return { host: endpoint, path: "" };
  }
}

async function ServiceRow({ dataset, live }: Row) {
  const { host, path } = splitEndpoint(live.endpoint);
  const locale = await getLocale();
  return (
    <tr className="border-t border-line align-top first:border-t-0">
      <th scope="row" className="px-5 py-5 text-left font-normal">
        <span className="block font-mono text-[14px] font-medium leading-snug text-loam">{dataset.short}</span>
        <span className="mt-1 block text-small text-muted">{dataset.kind}</span>
      </th>
      <td className="px-5 py-5">
        <p className="max-w-[58ch] text-small leading-[1.5] text-loam">{dataset.measures}</p>
        <p className="mt-1.5 max-w-[58ch] text-small leading-[1.5] text-loam-2">{dataset.use}</p>
      </td>
      <td className="px-5 py-5">
        <Chip tone={COVERAGE_TONE[live.coverage]} size="md">
          {coverageLabel(live.coverage, locale)}
        </Chip>
        {live.note ? <p className="mt-2.5 max-w-[30ch] text-caption text-muted">{live.note}</p> : null}
      </td>
      <td className="px-5 py-5">
        <ExternalLink href={live.docs} className="break-all font-mono text-[12px] leading-snug text-loam-2">
          {host}
        </ExternalLink>
        {path ? <p className="mt-1 break-all font-mono text-[12px] leading-snug text-muted">{path}</p> : null}
      </td>
    </tr>
  );
}

/** The same service as a stacked card, for screens narrower than `lg`. */
async function ServiceCard({ dataset, live }: Row) {
  const { host, path } = splitEndpoint(live.endpoint);
  const locale = await getLocale();
  const t = await getT();
  return (
    <li className="p-5">
      <h3 className="font-mono text-[14px] font-medium leading-snug text-loam">{dataset.short}</h3>
      <p className="mt-1 text-small text-muted">{dataset.kind}</p>
      <dl className="mt-4 space-y-4">
        <div>
          <dt className={LABEL}>{t("dataPage.live.col.gives")}</dt>
          <dd className="mt-1.5">
            <p className="max-w-[58ch] text-small leading-[1.5] text-loam">{dataset.measures}</p>
            <p className="mt-1.5 max-w-[58ch] text-small leading-[1.5] text-loam-2">{dataset.use}</p>
          </dd>
        </div>
        <div>
          <dt className={LABEL}>{t("dataPage.live.col.where")}</dt>
          <dd className="mt-1.5">
            <Chip tone={COVERAGE_TONE[live.coverage]} size="md">
              {coverageLabel(live.coverage, locale)}
            </Chip>
            {live.note ? <p className="mt-2.5 max-w-[40ch] text-caption text-muted">{live.note}</p> : null}
          </dd>
        </div>
        <div>
          <dt className={LABEL}>{t("dataPage.live.col.address")}</dt>
          <dd className="mt-1.5">
            <ExternalLink href={live.docs} className="break-all font-mono text-[12px] leading-snug text-loam-2">
              {host}
            </ExternalLink>
            {path ? <p className="mt-1 break-all font-mono text-[12px] leading-snug text-muted">{path}</p> : null}
          </dd>
        </div>
      </dl>
    </li>
  );
}

export async function LiveServices({
  datasets,
  fieldCount,
}: {
  datasets: readonly ResolvedDataset[];
  /** How many frozen example fields the app ships with, for the offline note. */
  fieldCount?: number;
}) {
  const t = await getT();
  const rows: Row[] = LIVE_SERVICE_KEYS.flatMap((key) => {
    const dataset = datasets.find((d) => d.key === key);
    return dataset?.live ? [{ dataset, live: dataset.live }] : [];
  });

  if (rows.length === 0) {
    return (
      <EmptyState>{t("dataPage.live.empty")}</EmptyState>
    );
  }

  return (
    <div>
      <ul
        aria-label={t("dataPage.live.caption")}
        className="divide-y divide-line overflow-hidden rounded-card border border-line bg-paper shadow-card lg:hidden"
      >
        {rows.map((row) => (
          <ServiceCard key={row.dataset.key} {...row} />
        ))}
      </ul>

      <div className="relative hidden overflow-x-auto rounded-card border border-line bg-paper shadow-card lg:block">
        <table className="w-full min-w-[56rem] table-fixed border-collapse text-left">
          <caption className="sr-only">{t("dataPage.live.caption")}</caption>
          <colgroup>
            <col className="w-[210px]" />
            <col />
            <col className="w-[210px]" />
            <col className="w-[270px]" />
          </colgroup>
          <thead>
            <tr className="border-b border-line bg-cream/50">
              <th scope="col" className={`${TH} text-left`}>
                {t("dataPage.live.col.service")}
              </th>
              <th scope="col" className={`${TH} text-left`}>
                {t("dataPage.live.col.gives")}
              </th>
              <th scope="col" className={`${TH} text-left`}>
                {t("dataPage.live.col.where")}
              </th>
              <th scope="col" className={`${TH} text-left`}>
                {t("dataPage.live.col.address")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <ServiceRow key={row.dataset.key} {...row} />
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-7 max-w-[84ch] text-body text-loam-2">
        {t("dataPage.live.outside")}{" "}
        {fieldCount ? t("dataPage.live.frozenCount", { count: fieldCount }) : t("dataPage.live.frozen")}
      </p>
    </div>
  );
}
