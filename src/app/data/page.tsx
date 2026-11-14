// /data: "Our data". A calm methods page: every dataset Exo Crop uses (what it measures, how finely it
// sees, which years, why), how the planting advice works, what we can't see, and a plain glossary.
// Dataset names, years, resolutions and links come from the Source objects in data/fields/*.json
// (see src/components/data-page/registry.ts), so the page follows the data when the pipeline reruns.

import type { Metadata } from "next";
import Link from "next/link";

import { GROUP_COPY, GROUP_ORDER, type DatasetGroup } from "@/components/data-page/catalog";
import { DatasetList, ReferenceList } from "@/components/data-page/DatasetList";
import { GlobePanel } from "@/components/data-page/GlobePanel";
import { GlossaryList } from "@/components/data-page/GlossaryList";
import { Limits } from "@/components/data-page/Limits";
import { DrySpellDefinition, PlantingMethod } from "@/components/data-page/PlantingMethod";
import { buildRegistry, type ResolvedDataset } from "@/components/data-page/registry";
import { ResolutionScale } from "@/components/data-page/ResolutionScale";
import { CONTENT_WIDTH, PAGE_COLUMNS, Section } from "@/components/data-page/Section";
import { buttonClass } from "@/components/shared/Button";
import { Footer } from "@/components/shared/Footer";
import { Header } from "@/components/shared/Header";
import { Icon } from "@/components/shared/Icon";
import { SIX_COUNTY_BBOX } from "@/components/shared/geo/projection";
import { loadField, loadFieldIndex, loadGlossary, type LoadedField } from "@/lib/content";

export const metadata: Metadata = {
  title: "Our data",
  description:
    "Every NASA and USDA dataset Exo Crop reads: what it measures, how finely it sees, which years it covers and why. Plus how the planting advice works and what the data cannot see.",
};

/** The Honduras example field: left out of the field index on purpose, loaded directly. */
const HONDURAS_ID = "choluteca";

function isField(field: LoadedField | null): field is LoadedField {
  return field !== null;
}

function find(all: readonly ResolvedDataset[], key: string): ResolvedDataset | undefined {
  return all.find((d) => d.key === key);
}

export default async function DataPage() {
  const [index, glossary] = await Promise.all([loadFieldIndex(), loadGlossary()]);
  const loaded = await Promise.all([...index.map((f) => f.id), HONDURAS_ID].map((id) => loadField(id)));
  const fields = loaded.filter(isField);
  const honduras = fields.find((f) => f.id === HONDURAS_ID);
  const charlotteFields = fields.filter((f) => f.id !== HONDURAS_ID);

  const registry = buildRegistry(fields);
  const { all, groups } = registry;
  const sampleData = fields.some((f) => f._meta?.mock === true);

  const markers = [
    {
      lat: (SIX_COUNTY_BBOX.north + SIX_COUNTY_BBOX.south) / 2,
      lon: (SIX_COUNTY_BBOX.east + SIX_COUNTY_BBOX.west) / 2,
      label: "the Charlotte area",
    },
    ...(honduras && Number.isFinite(honduras.lat) && Number.isFinite(honduras.lon)
      ? [{ lat: honduras.lat, lon: honduras.lon, label: "Choluteca, Honduras" }]
      : []),
  ];

  // The Earth picture is listed with the NASA sets but no advice comes from it, so it is not counted as data.
  const nasaDatasets = groups.nasa.filter((d) => d.key !== "blue-marble").length;
  const nasaRecords = registry.axis
    ? `NASA satellite records back to ${registry.axis.min}`
    : "decades of NASA satellite records";
  const facts: { label: string; value: string }[] = [
    { label: "NASA datasets", value: String(nasaDatasets) },
    ...(registry.axis ? [{ label: "Longest NASA record", value: `${registry.axis.min}–${registry.axis.max}` }] : []),
    { label: "USDA records", value: String(groups.usda.length) },
    { label: "Other sources", value: String(groups.other.length) },
  ];

  const visibleGroups = GROUP_ORDER.filter((g) => groups[g].length > 0);
  const jumps = [
    ...visibleGroups.map((g) => ({ href: `#${GROUP_COPY[g].id}`, label: GROUP_COPY[g].title })),
    { href: "#scale", label: "How much ground one reading covers" },
    { href: "#planting", label: "How the planting advice works" },
    { href: "#limits", label: "What we can't see" },
    { href: "#next", label: "Where it goes next" },
    { href: "#glossary", label: "Science words" },
  ];

  const reading = {
    smap: find(all, "smap")?.source.resolution,
    imerg: find(all, "imerg")?.source.resolution,
    grace: find(all, "grace")?.source.resolution,
    gaez: find(all, "gaez")?.source.resolution,
  };
  const blueMarble = find(all, "blue-marble");
  const fieldAcres = charlotteFields.flatMap((f) => (typeof f.acres === "number" ? [f.acres] : []));

  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-[1600px] flex-1 px-8 pb-24 pt-14">
        {/* Title, one paragraph on what Exo Crop reads, the globe, and the dataset list. The left cell runs the
            full height of the list, so the globe can stay in view beside it while the datasets scroll. */}
        <div className={PAGE_COLUMNS}>
          <div>
            <h1 className="text-[64px] leading-[1] tracking-tight">Our data</h1>
            <div className="sticky top-24 mt-6">
              <GlobePanel
                markers={markers}
                credit={blueMarble ? { text: "NASA Blue Marble", url: blueMarble.source.url } : undefined}
              />
            </div>
          </div>

          <div className={`min-w-0 ${CONTENT_WIDTH}`}>
            <p className="max-w-[58ch] text-[21px] leading-[1.5] text-loam">
              Exo Crop reads {nasaRecords} and USDA farm records for one field, then turns them into plain sentences, a
              comparison of crop rotations and the best days to plant. This page lists every dataset it uses: what it
              measures, how finely it sees, which years it covers and why we use it.
            </p>
            <dl
              className="mt-8 grid justify-between gap-x-6 border-y border-line py-5"
              style={{ gridTemplateColumns: `repeat(${facts.length}, auto)` }}
            >
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt className="text-[13px] leading-5 text-muted">{fact.label}</dt>
                  <dd className="figure mt-1 whitespace-nowrap text-[26px] leading-none text-loam">{fact.value}</dd>
                </div>
              ))}
            </dl>
            {sampleData ? (
              <p className="mt-5 flex max-w-[66ch] items-start gap-2.5 text-base leading-[1.5] text-loam-2">
                <Icon name="info" className="mt-[3px] shrink-0 text-muted" />
                <span>
                  Dataset names and links are the real ones. Years and resolutions come from the sample field files for
                  now and are confirmed after the final data run. The numbers inside the example fields are sample
                  values.
                </span>
              </p>
            ) : null}

            <nav aria-label="On this page" className="mt-10">
              <ul className="flex flex-wrap gap-2">
                {jumps.map((jump) => (
                  <li key={jump.href}>
                    <a
                      href={jump.href}
                      className="inline-flex h-9 items-center rounded-control border border-line bg-paper px-3.5 text-[14px] font-medium text-loam-2 no-underline transition-colors duration-150 hover:border-sage hover:bg-sage-soft"
                    >
                      {jump.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            {visibleGroups.map((group: DatasetGroup) => (
              <section key={group} id={GROUP_COPY[group].id} aria-labelledby={`${GROUP_COPY[group].id}-heading`} className="mt-14 scroll-mt-24">
                <h2 id={`${GROUP_COPY[group].id}-heading`} className="text-[30px] leading-[1.1]">
                  {GROUP_COPY[group].title}
                </h2>
                <p className="mb-6 mt-2 max-w-[60ch] text-base leading-[1.5] text-loam-2">{GROUP_COPY[group].lede}</p>
                <DatasetList items={groups[group]} axis={registry.axis} label={GROUP_COPY[group].title} />
                {group === "other" && registry.references.length > 0 ? (
                  <div className="mt-10">
                    <h3 className="text-[19px]">Guides the field files also cite</h3>
                    <p className="mb-3 mt-1 max-w-[60ch] text-base leading-[1.5] text-loam-2">
                      Reference guides rather than data, used for the crop facts behind the rotation scores.
                    </p>
                    <ReferenceList items={registry.references} />
                  </div>
                ) : null}
              </section>
            ))}
          </div>
        </div>

        <div className="mt-24 space-y-24">
          <Section
            id="scale"
            title="How much ground one reading covers"
            lede="Satellites see kilometres, not your fence line: check locally. Here is that sentence, drawn to scale."
          >
            <ResolutionScale datasets={all} fieldAcres={fieldAcres} />
          </Section>

          <Section
            id="planting"
            title="How the planting advice works"
            lede="Two methods estimate the chance that a dry spell follows planting: a count of look-alike seasons, and a small neural network. Both are tested on years they never saw."
            aside={<DrySpellDefinition />}
          >
            <PlantingMethod
              rain={find(all, "imerg")}
              soil={find(all, "smap")}
              heat={find(all, "power")}
              forecast={find(all, "open-meteo")}
              soilSurvey={find(all, "ssurgo")}
              exampleFields={charlotteFields.map((f) => ({ id: f.id, name: f.name }))}
              sampleData={sampleData}
            />
          </Section>

          <Section
            id="limits"
            title="What we can't see"
            lede="Where the data is blunt, and what we leave out. We would rather say so than hide it."
          >
            <Limits reading={reading} />
          </Section>

          <Section
            id="next"
            title="Where it goes next"
            lede="The same method, pointed at a place with far less data."
          >
            <div className="rounded-card border border-sky/50 bg-sky/10 p-7">
              <p className="text-base font-medium leading-[1.5] text-loam-2">Coarser estimate: no field-level crop history here.</p>
              <h3 className="mt-2 text-[26px] leading-[1.15]">Maize growers in Choluteca, Honduras</h3>
              <p className="mt-3 max-w-[62ch] text-[16px] leading-[1.55] text-loam-2">
                Exo Crop has an early look at a maize farm near Choluteca. It uses the same NASA data and gives each
                strategy the same five-part explanation: why it was suggested, the evidence, the benefits, the gaps
                and what to check locally.
              </p>
              {honduras && honduras.strategies.length > 0 ? (
                <p className="mt-3 max-w-[62ch] text-[16px] leading-[1.55] text-loam-2">
                  {honduras.strategies.length === 1
                    ? "It covers one strategy:"
                    : `It compares ${honduras.strategies.length} strategies:`}
                </p>
              ) : null}
              {honduras && honduras.strategies.length > 0 ? (
                <ul className="mt-2 max-w-[62ch] divide-y divide-sky/40 border-y border-sky/40">
                  {honduras.strategies.map((s) => (
                    <li key={s.id} className="py-2.5 text-[16px] text-loam">
                      {s.name}
                    </li>
                  ))}
                </ul>
              ) : null}
              <Link href="/honduras" className={buttonClass("primary", "md", "mt-6 text-paper!")}>
                See the Honduras page
                <Icon name="arrowRight" size={20} />
              </Link>
            </div>
          </Section>

          <Section
            id="glossary"
            title="Science words in plain language"
            lede="The terms you will meet on the field pages, as short as we can make them."
          >
            <GlossaryList glossary={glossary} />
          </Section>
        </div>
      </main>
      <Footer />
    </>
  );
}
