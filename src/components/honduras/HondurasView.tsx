// The body of /honduras: intro, coarse-data banner, three findings, three strategies, links back.
// Server component. Renders from data/fields/choluteca.json (a LoadedField) and the glossary;
// every number on this page comes from that file. Missing or oddly shaped pieces show
// "Not enough data" and say why instead of crashing.

import Link from "next/link";

import { FindingCard } from "@/components/story/FindingCard";
import { buttonClass } from "@/components/shared/Button";
import { CARD_CLASS } from "@/components/shared/Card";
import { CropSwatch } from "@/components/shared/CropSwatch";
import { formatAcres } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import { layoutSeasons } from "@/components/shared/seasons";
import { EmptyState } from "@/components/shared/States";
import { CROP_KIND_ORDER, type CropKind } from "@/components/shared/crops";
import type { LoadedField } from "@/lib/content";
import type { Finding, FindingId, Glossary, Strategy } from "@/lib/types";

import { CoarseBanner } from "./CoarseBanner";
import { StrategyCard } from "./StrategyCard";

/** The three findings shown here, in this order. The other two stay in the data file. */
const SHOWN_FINDINGS: readonly FindingId[] = ["bare-months", "risky-seasons", "water-trend"];

const FINDING_NAME: Record<FindingId, string> = {
  "bare-months": "bare months",
  "risky-seasons": "risky seasons",
  "water-trend": "water trend",
  erosion: "erosion risk",
  frost: "frost window",
};

const COUNT_WORD = ["No", "One", "Two", "Three", "Four", "Five"];

function joinWords(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function coordinates(lat: number, lon: number): string | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? "E" : "W"}`;
}

function SectionHeading({ id, title, children }: { id: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-7 max-w-3xl">
      <h2 id={id} className="text-[34px] leading-[1.1]">
        {title}
      </h2>
      {children ? <p className="mt-3 text-[17px] text-loam-2">{children}</p> : null}
    </div>
  );
}

function Glance({ field }: { field: LoadedField }) {
  const acres = formatAcres(field.acres);
  const coords = coordinates(field.lat, field.lon);
  const rows: { label: string; value: string }[] = [
    { label: "Place", value: field.county },
    ...(coords ? [{ label: "Location", value: coords }] : []),
    ...(field.rotation?.label ? [{ label: "What you grow now", value: `${field.rotation.label} (assumed)` }] : []),
    ...(acres ? [{ label: "Plot size", value: acres }] : []),
    { label: "Units", value: "Rain in millimetres (mm), slope in percent; plot size in acres, as given in the data file" },
  ].filter((r) => r.value);

  return (
    <aside aria-labelledby="glance-title" className={`${CARD_CLASS} p-6`}>
      <h2 id="glance-title" className="text-[20px]">
        This plot at a glance
      </h2>
      <dl className="mt-3 m-0">
        {rows.map((r) => (
          <div key={r.label} className="flex gap-4 border-t border-line py-2.5 first:border-t-0">
            <dt className="w-[132px] shrink-0 text-[14px] text-muted">{r.label}</dt>
            <dd className="m-0 min-w-0 text-[15px] text-loam">
              <span className={r.label === "Location" ? "figure" : ""}>{r.value}</span>
            </dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}

export function HondurasView({ field, glossary }: { field: LoadedField; glossary: Glossary }) {
  const findings: Finding[] = Array.isArray(field.findings) ? field.findings.filter((f) => f && typeof f.id === "string") : [];
  const shown = SHOWN_FINDINGS.map((id) => findings.find((f) => f.id === id)).filter((f): f is Finding => !!f);
  const hidden = findings.filter((f) => !shown.includes(f));

  const strategies: Strategy[] = Array.isArray(field.strategies)
    ? field.strategies.filter((s) => s && typeof s.id === "string" && typeof s.name === "string")
    : [];
  const current = strategies.find((s) => s.isCurrent);
  const ordered = current ? [current, ...strategies.filter((s) => s !== current)] : strategies;

  const kinds = new Set<CropKind>();
  for (const s of ordered) {
    if (!Array.isArray(s.sequence)) continue;
    for (const seg of layoutSeasons(s.sequence, "choluteca").segments) kinds.add(seg.kind);
  }

  const planting =
    field.planting &&
    Array.isArray(field.planting.days) &&
    typeof field.planting.bestDate === "string" &&
    typeof field.planting.crop === "string"
      ? field.planting
      : null;

  return (
    <main className="mx-auto w-full max-w-[1200px] flex-1 px-8 pb-24 pt-8">
      <Link
        href="/"
        className="inline-flex h-10 items-center gap-2 rounded-control pr-3 text-[15px] font-medium no-underline hover:underline"
      >
        <Icon name="arrowLeft" />
        Find your field
      </Link>

      {/* The key caveat comes first, so it is on screen before any scrolling. */}
      <div className="mb-2 mt-4">
        <CoarseBanner note={field._meta?.cropHistoryNote} placeholder={field._meta?.mock === true} />
      </div>

      {/* Intro */}
      <section aria-labelledby="honduras-title" className="mt-8 grid grid-cols-[minmax(0,1fr)_380px] items-start gap-14">
        <div>
          <p className="inline-flex h-8 items-center gap-2 rounded-full border border-line bg-paper px-3.5 text-[14px] font-medium text-loam-2">
            <Icon name="pin" size={16} />
            {field.county}
          </p>
          <h1 id="honduras-title" className="mt-4 text-[56px] leading-[1.03]">
            Where Exo Crop goes next
          </h1>
          <p className="mt-5 max-w-2xl font-display text-[24px] font-medium leading-snug tracking-tight text-loam-2">
            The same method as the Charlotte-area product, with coarser data, for maize growers in Choluteca.
          </p>
          <p className="mt-5 max-w-2xl text-[17px] text-loam-2">
            This page is for maize growers in Choluteca, in Honduras&rsquo;s dry corridor. Exo Crop reads NASA
            satellite data for your area, says what it finds in plain sentences, and compares what you grow now with
            other options. Each option comes with its evidence, what you gain, and what we do not know. Because the
            data here is coarser, use it as a first look to talk through with your local extension technician.
          </p>
        </div>
        <Glance field={field} />
      </section>

      {/* Findings */}
      <section aria-labelledby="findings-title" className="mt-16">
        <SectionHeading id="findings-title" title="What the satellites show for your field">
          Three findings from NASA data, read for this part of Choluteca. Each one says where it comes from.
        </SectionHeading>
        {shown.length > 0 ? (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(340px,1fr))] gap-5">
            {shown.map((f) => (
              <div key={f.id} className="flex flex-col [&>*]:flex-1">
                <FindingCard finding={f} glossary={glossary} />
              </div>
            ))}
          </div>
        ) : (
          <EmptyState>The Honduras data file has no findings for the bare months, risky seasons or water trend.</EmptyState>
        )}
        {hidden.length > 0 ? (
          <p className="mt-4 text-[16px] text-loam-2">
            {COUNT_WORD[hidden.length] ?? hidden.length} more {hidden.length === 1 ? "finding" : "findings"},{" "}
            {joinWords(hidden.map((f) => FINDING_NAME[f.id] ?? f.id))}, {hidden.length === 1 ? "is" : "are"} in the
            data but not shown here.
          </p>
        ) : null}
      </section>

      {/* Strategies */}
      <section aria-labelledby="strategies-title" className="mt-20">
        <SectionHeading id="strategies-title" title="Three strategies for your field">
          Maize alone is what you grow now. The others are options to consider. Each card shows how the strategy
          fills the year, how it scores, and the five-part explanation: why we suggest it, the evidence, what you gain,
          what we don&rsquo;t know, and what to check with your local extension technician.
        </SectionHeading>

        {ordered.length > 0 ? (
          <>
            <ul className="mb-5 flex flex-wrap gap-x-4 gap-y-1.5">
              {CROP_KIND_ORDER.filter((k) => kinds.has(k)).map((k) => (
                <li key={k}>
                  <CropSwatch kind={k} label={k === "corn" ? "Maize" : undefined} />
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-8">
              {ordered.map((s) => (
                <StrategyCard
                  key={s.id}
                  strategy={s}
                  current={s.isCurrent ? undefined : current}
                  planting={planting}
                  glossary={glossary}
                />
              ))}
            </div>
            {ordered.length < 3 ? (
              <EmptyState className="mt-6">
                The data file lists {ordered.length === 1 ? "one strategy" : `${ordered.length} strategies`}; Exo Crop
                compares at least three, including what you grow now.
              </EmptyState>
            ) : null}
            <p className="mt-5 max-w-3xl text-[16px] text-loam-2">
              Scores are rough relative estimates. Water, Soil, Erosion and Climate fit follow the evidence listed under
              each strategy; the data file lists no source for Income and Pests, and no Honduran price data is used, so
              check prices and pests with your local extension technician. For water, a higher score means the crop
              needs less water or fits the plot&rsquo;s water better. Satellites see kilometres, not your fence line:
              check locally.
            </p>
          </>
        ) : (
          <EmptyState>The Honduras data file has no strategies to compare.</EmptyState>
        )}
      </section>

      {/* Back to the main product */}
      <section
        aria-labelledby="back-title"
        className={`${CARD_CLASS} mt-20 flex items-center justify-between gap-10 p-8`}
      >
        <div className="max-w-2xl">
          <h2 id="back-title" className="text-[28px]">
            Back to the Charlotte-area product
          </h2>
          <p className="mt-2 text-[16px] text-loam-2">
            Pick a field near Charlotte, North Carolina, to see the same method with field-level crop history, or read
            where every number comes from.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <Link href="/" className={buttonClass("primary", "md", "text-paper!")}>
            Find your field
            <Icon name="arrowRight" />
          </Link>
          <Link href="/data" className={buttonClass("secondary", "md", "text-loam!")}>
            Our data
          </Link>
        </div>
      </section>
    </main>
  );
}
