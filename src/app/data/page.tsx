// /data: "Our data". A methods page: every dataset Exo Crop uses (what it measures, how finely it sees, which
// years, why), every public service it reads live and where each one works, how the planting advice works,
// what we can't see, the Honduras sample case and a plain glossary.
// Dataset names, years, resolutions and links come from the Source objects in data/fields/*.json
// (see src/components/data-page/registry.ts), so the page follows the data when the pipeline reruns.
// The live services come from the catalogue (catalog.ts). This page lists them and never calls them.

import type { Metadata } from "next";

import { GROUP_COPY, GROUP_ORDER, LIVE_SERVICE_KEYS, type DatasetGroup } from "@/components/data-page/catalog";
import { DatasetList, ReferenceList } from "@/components/data-page/DatasetList";
import { GlobePanel } from "@/components/data-page/GlobePanel";
import { GlossaryList } from "@/components/data-page/GlossaryList";
import { Hero, type Fact } from "@/components/data-page/Hero";
import { HondurasShowcase } from "@/components/data-page/HondurasShowcase";
import { Limits } from "@/components/data-page/Limits";
import { LiveServices } from "@/components/data-page/LiveServices";
import { DrySpellDefinition, PlantingMethod } from "@/components/data-page/PlantingMethod";
import { buildRegistry, type ResolvedDataset } from "@/components/data-page/registry";
import { ResolutionScale } from "@/components/data-page/ResolutionScale";
import { Section } from "@/components/data-page/Section";
import { chipClass } from "@/components/shared/Chip";
import { Footer } from "@/components/shared/Footer";
import { Header } from "@/components/shared/Header";
import { loadField, loadFieldIndex, loadGlossary, type LoadedField } from "@/lib/content";
import { REGIONS, REGION_LABEL, isRegion } from "@/lib/regions";

export const metadata: Metadata = {
  title: "Our data",
  description:
    "Every NASA and USDA dataset Exo Crop reads, every public service it asks live and where each one works, plus how the planting advice works and what the data cannot see.",
};

/** The Honduras example field: loaded directly, and kept out of the Charlotte-area numbers. */
const HONDURAS_ID = "choluteca";

/** The region of an index row that carries no `region` key: the original Charlotte-area fields. */
const DEFAULT_REGION = "piedmont";

/** The Honduras example field has no region key in its file. It sits in the Dry Corridor. */
const HONDURAS_REGION = "dry-corridor";

function isField(field: LoadedField | null): field is LoadedField {
  return field !== null;
}

function find(all: readonly ResolvedDataset[], key: string): ResolvedDataset | undefined {
  return all.find((d) => d.key === key);
}

/** The optional `region` key an index item may carry ("piedmont", "choluteca", ...). Items without one are the original Charlotte-area fields. */
function regionOf(summary: unknown): string | undefined {
  if (typeof summary !== "object" || summary === null) return undefined;
  const region = (summary as { region?: unknown }).region;
  return typeof region === "string" && region !== "" ? region : undefined;
}

export default async function DataPage() {
  const [index, glossary] = await Promise.all([loadFieldIndex(), loadGlossary()]);
  const ids = [...new Set([...index.map((f) => f.id), HONDURAS_ID])];
  const loaded = await Promise.all(ids.map((id) => loadField(id)));
  const fields = loaded.filter(isField);
  const honduras = fields.find((f) => f.id === HONDURAS_ID);

  // The Charlotte-area example fields: no region key, or the Piedmont. They set the width marked on the scale.
  const charlotteIds = new Set(
    index.filter((s) => s.id !== HONDURAS_ID && [undefined, "piedmont"].includes(regionOf(s))).map((s) => s.id),
  );
  const charlotteFields = fields.filter((f) => charlotteIds.has(f.id));

  const registry = buildRegistry(fields);
  const { all, groups } = registry;
  const sampleData = fields.some((f) => f._meta?.mock === true);

  // One dot per region that has example fields, at the mean position of that region's fields, so the globe and
  // its caption name every region. Regions come in the order of REGIONS, so the first dot is the Charlotte area.
  const regionPoints = new Map<string, { lat: number; lon: number }[]>();
  const addPoint = (region: string, lat: number, lon: number) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    regionPoints.set(region, [...(regionPoints.get(region) ?? []), { lat, lon }]);
  };
  for (const s of index) addPoint(regionOf(s) ?? DEFAULT_REGION, s.lat, s.lon);
  if (honduras && !index.some((s) => s.id === HONDURAS_ID)) {
    addPoint(regionOf(honduras) ?? HONDURAS_REGION, honduras.lat, honduras.lon);
  }
  const regionRank = (region: string) => {
    const rank = REGIONS.findIndex((r) => r === region);
    return rank === -1 ? REGIONS.length : rank;
  };
  const markers = [...regionPoints]
    .sort(([a], [b]) => regionRank(a) - regionRank(b))
    .map(([region, points]) => {
      const name = isRegion(region) ? REGION_LABEL[region] : region;
      return {
        lat: points.reduce((sum, p) => sum + p.lat, 0) / points.length,
        lon: points.reduce((sum, p) => sum + p.lon, 0) / points.length,
        label: `${name} (${points.length} ${points.length === 1 ? "field" : "fields"})`,
      };
    });

  // The pictures (Blue Marble, GIBS) are listed with the NASA sets but no advice comes from them, so they are not counted as data.
  const nasaDatasets = groups.nasa.filter((d) => d.scope === "field").length;
  const liveServices = LIVE_SERVICE_KEYS.filter((key) => find(all, key)?.live !== undefined).length;
  const nasaRecords = registry.axis
    ? `NASA satellite and weather records back to ${registry.axis.min}`
    : "decades of NASA satellite and weather records";
  const facts: Fact[] = [
    { label: "NASA datasets", value: String(nasaDatasets) },
    ...(registry.axis ? [{ label: "Longest NASA record", value: `${registry.axis.min}–${registry.axis.max}` }] : []),
    { label: "USDA records", value: String(groups.usda.length) },
    { label: "Live services", value: String(liveServices) },
  ];

  const visibleGroups = GROUP_ORDER.filter((g) => groups[g].length > 0);
  const jumps = [
    ...visibleGroups.map((g) => ({ href: `#${GROUP_COPY[g].id}`, label: GROUP_COPY[g].jump })),
    ...(liveServices > 0 ? [{ href: "#live", label: "What we read live" }] : []),
    { href: "#scale", label: "How much ground a reading covers" },
    { href: "#planting", label: "Planting advice" },
    { href: "#limits", label: "What we can't see" },
    { href: "#next", label: "Sample case: Honduras" },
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
      <main className="flex-1">
        <Hero
          lede={
            <>
              Exo Crop reads {nasaRecords}, and USDA farm records, for one field, then turns them into plain sentences.
              This page names every dataset and service it uses: what each measures, how finely it sees and which years
              it covers.
            </>
          }
          facts={facts}
          sampleNote={
            sampleData
              ? "Dataset names and links are real. Years and resolutions are sample values until the final data run is confirmed."
              : undefined
          }
          globe={
            <GlobePanel
              markers={markers}
              credit={blueMarble ? { text: "NASA Blue Marble", url: blueMarble.source.url } : undefined}
            />
          }
        />

        <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8 pb-24">
          <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 py-6 md:py-9">
            <span className="eyebrow mr-3">On this page</span>
            {jumps.map((jump) => (
              <a
                key={jump.href}
                href={jump.href}
                className={chipClass(
                  "outline",
                  "md",
                  "no-underline transition-colors duration-150 hover:border-teal/30 hover:bg-teal-soft pointer-coarse:h-11",
                )}
              >
                {jump.label}
              </a>
            ))}
          </nav>

          <div className="space-y-16 md:space-y-24">
            {visibleGroups.map((group: DatasetGroup) => (
              <Section
                key={group}
                id={GROUP_COPY[group].id}
                eyebrow={GROUP_COPY[group].eyebrow}
                title={GROUP_COPY[group].title}
                lede={GROUP_COPY[group].lede}
              >
                <DatasetList items={groups[group]} axis={registry.axis} label={GROUP_COPY[group].title} />
                {group === "other" && registry.references.length > 0 ? (
                  <div className="mt-12">
                    <h3 className="text-h4">Guides the example fields also cite</h3>
                    <p className="mb-4 mt-1 max-w-[60ch] text-body text-loam-2">
                      Reference guides rather than data, used for the crop facts behind the rotation scores.
                    </p>
                    <ReferenceList items={registry.references} />
                  </div>
                ) : null}
              </Section>
            ))}

            {liveServices > 0 ? (
              <Section
                id="live"
                wide
                eyebrow="Live"
                title="What we read live, and where it works"
                lede="Search any place on Earth and the app asks these public services about it, with no account or key. Each one is listed with the part of the world it answers for."
              >
                <LiveServices datasets={all} fieldCount={fields.length} />
              </Section>
            ) : null}

            <Section
              id="scale"
              eyebrow="Scale"
              title="How much ground one reading covers"
              lede="One reading covers far more than one field. Here it is drawn to scale."
            >
              <ResolutionScale datasets={all} fieldAcres={fieldAcres} />
            </Section>

            <Section
              id="planting"
              eyebrow="Method"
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
              eyebrow="Limits"
              title="What we can't see"
              lede="Where the data is blunt, and what we leave out. We would rather say so than hide it."
            >
              <Limits reading={reading} />
            </Section>

            <HondurasShowcase field={honduras ?? null} />

            <Section
              id="glossary"
              eyebrow="Glossary"
              title="Science words in plain language"
              lede="The terms you will meet on the field pages, as short as we can make them."
            >
              <GlossaryList glossary={glossary} />
            </Section>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
