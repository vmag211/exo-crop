// "What we read live, and where it works": one row for every public service the app's server asks when
// someone searches for a place. The rows come from the `live` blocks in catalog.ts, in the order of
// LIVE_SERVICE_KEYS, so this table and the dataset cards cannot disagree. This page lists the services:
// it never calls them.

import { LIVE_SERVICE_KEYS, type LiveInfo } from "@/components/data-page/catalog";
import { COVERAGE } from "@/components/data-page/coverage";
import { ExternalLink } from "@/components/data-page/DatasetList";
import type { ResolvedDataset } from "@/components/data-page/registry";
import { Chip } from "@/components/shared/Chip";
import { EmptyState } from "@/components/shared/States";

const TH = "px-5 py-3 text-caption font-medium text-muted";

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

function ServiceRow({ dataset, live }: Row) {
  const { host, path } = splitEndpoint(live.endpoint);
  const coverage = COVERAGE[live.coverage];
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
        <Chip tone={coverage.tone} size="md">
          {coverage.label}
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

export function LiveServices({
  datasets,
  fieldCount,
}: {
  datasets: readonly ResolvedDataset[];
  /** How many frozen example fields the app ships with, for the offline note. */
  fieldCount?: number;
}) {
  const rows: Row[] = LIVE_SERVICE_KEYS.flatMap((key) => {
    const dataset = datasets.find((d) => d.key === key);
    return dataset?.live ? [{ dataset, live: dataset.live }] : [];
  });

  if (rows.length === 0) {
    return (
      <EmptyState>
        No live service is listed in the catalog yet, so there is nothing to show here. The example fields work
        without them.
      </EmptyState>
    );
  }

  return (
    <div>
      <div className="relative overflow-x-auto rounded-card border border-line bg-paper shadow-card">
        <table className="w-full min-w-[56rem] table-fixed border-collapse text-left">
          <caption className="sr-only">
            Public services the app reads live: what each gives your field, where it works, and its address
          </caption>
          <colgroup>
            <col className="w-[210px]" />
            <col />
            <col className="w-[210px]" />
            <col className="w-[270px]" />
          </colgroup>
          <thead>
            <tr className="border-b border-line bg-cream/50">
              <th scope="col" className={`${TH} text-left`}>
                Service
              </th>
              <th scope="col" className={`${TH} text-left`}>
                What it gives your field
              </th>
              <th scope="col" className={`${TH} text-left`}>
                Where it works
              </th>
              <th scope="col" className={`${TH} text-left`}>
                Address, linked to its docs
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
        Outside the United States the app has no crop history and no soil survey, because the USDA Cropland Data Layer
        and the SSURGO soil survey cover only the United States and the live field outlines reach little beyond
        Minnesota. For a place there, those parts say &ldquo;Not enough data&rdquo; instead of guessing; rain,
        temperature, greenness, slope and the forecast still come from the worldwide services above. The{" "}
        {fieldCount ? `${fieldCount} example fields` : "example fields"} in the US and Central America are frozen
        files, so the demo runs offline. A place you search for is read live, which needs an internet connection, and
        if a service is down or has nothing for that place, that part says &ldquo;Not enough data&rdquo; too.
      </p>
    </div>
  );
}
