// /data: "Our data". A methods page: every dataset Exo Crop uses (what it measures, how finely it sees, which
// years, why), every public service it reads live and where each one works, how the planting advice works,
// what we can't see, the Honduras sample case and a plain glossary.
// Dataset names, years, resolutions and links come from the Source objects in data/fields/*.json
// (see src/components/data-page/registry.ts), so the page follows the data when the pipeline reruns.
// The live services come from the catalogue (catalog.ts). This page lists them and never calls them.

import type { Metadata } from "next";

import { GROUP_ORDER, LIVE_SERVICE_KEYS, groupCopy, type DatasetGroup } from "@/components/data-page/catalog";
import { DatasetList, ReferenceList } from "@/components/data-page/DatasetList";
import { GlobePanel } from "@/components/data-page/GlobePanel";
import { GlossaryList } from "@/components/data-page/GlossaryList";
import { Hero, type Fact } from "@/components/data-page/Hero";
import { HondurasShowcase } from "@/components/data-page/HondurasShowcase";
import { Limits } from "@/components/data-page/Limits";
import { LiveServices } from "@/components/data-page/LiveServices";
import { DrySpellDefinition, PlantingMethod } from "@/components/data-page/PlantingMethod";
import { buildRegistry, localizeFact, type ResolvedDataset } from "@/components/data-page/registry";
import { ResolutionScale } from "@/components/data-page/ResolutionScale";
import { Section } from "@/components/data-page/Section";
import { chipClass } from "@/components/shared/Chip";
import { Footer } from "@/components/shared/Footer";
import { Header } from "@/components/shared/Header";
import { loadField, loadFieldIndex, loadGlossary, type LoadedField } from "@/lib/content";
import { getLocale, getT } from "@/lib/i18n/server";
import { REGIONS, isRegion, regionLabel } from "@/lib/regions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("dataPage.meta.title"), description: t("dataPage.meta.description") };
}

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
  const locale = await getLocale();
  const t = await getT();
  const copy = groupCopy(locale);
  const [index, glossary] = await Promise.all([loadFieldIndex(locale), loadGlossary(locale)]);
  const ids = [...new Set([...index.map((f) => f.id), HONDURAS_ID])];
  const loaded = await Promise.all(ids.map((id) => loadField(id, locale)));
  const fields = loaded.filter(isField);
  const honduras = fields.find((f) => f.id === HONDURAS_ID);

  // The Charlotte-area example fields: no region key, or the Piedmont. They set the width marked on the scale.
  const charlotteIds = new Set(
    index.filter((s) => s.id !== HONDURAS_ID && [undefined, "piedmont"].includes(regionOf(s))).map((s) => s.id),
  );
  const charlotteFields = fields.filter((f) => charlotteIds.has(f.id));

  const registry = buildRegistry(fields, locale);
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
      const name = isRegion(region) ? regionLabel(region, locale) : region;
      return {
        lat: points.reduce((sum, p) => sum + p.lat, 0) / points.length,
        lon: points.reduce((sum, p) => sum + p.lon, 0) / points.length,
        label: t(points.length === 1 ? "dataPage.marker.one" : "dataPage.marker.other", {
          name,
          count: points.length,
        }),
      };
    });

  // The pictures (Blue Marble, GIBS) are listed with the NASA sets but no advice comes from them, so they are not counted as data.
  const nasaDatasets = groups.nasa.filter((d) => d.scope === "field").length;
  const liveServices = LIVE_SERVICE_KEYS.filter((key) => find(all, key)?.live !== undefined).length;
  const lede = registry.axis
    ? t("dataPage.page.lede.year", { year: String(registry.axis.min) })
    : t("dataPage.page.lede.noYear");
  const facts: Fact[] = [
    { label: t("dataPage.fact.nasa"), value: String(nasaDatasets) },
    ...(registry.axis
      ? [{ label: t("dataPage.fact.record"), value: `${registry.axis.min}–${registry.axis.max}` }]
      : []),
    { label: t("dataPage.fact.usda"), value: String(groups.usda.length) },
    { label: t("dataPage.fact.live"), value: String(liveServices) },
  ];

  const visibleGroups = GROUP_ORDER.filter((g) => groups[g].length > 0);
  const jumps = [
    ...visibleGroups.map((g) => ({ href: `#${copy[g].id}`, label: copy[g].jump })),
    ...(liveServices > 0 ? [{ href: "#live", label: t("dataPage.jump.live") }] : []),
    { href: "#scale", label: t("dataPage.jump.scale") },
    { href: "#planting", label: t("dataPage.jump.planting") },
    { href: "#limits", label: t("dataPage.jump.limits") },
    { href: "#next", label: t("dataPage.jump.next") },
    { href: "#glossary", label: t("dataPage.jump.glossary") },
  ];

  const resolutionOf = (key: string) => {
    const text = find(all, key)?.source.resolution;
    return text ? localizeFact(text, locale) : undefined;
  };
  const reading = {
    smap: resolutionOf("smap"),
    imerg: resolutionOf("imerg"),
    grace: resolutionOf("grace"),
    gaez: resolutionOf("gaez"),
  };
  const blueMarble = find(all, "blue-marble");
  const fieldAcres = charlotteFields.flatMap((f) => (typeof f.acres === "number" ? [f.acres] : []));

  return (
    <>
      <Header />
      <main className="flex-1">
        <Hero
          lede={`${lede} ${t("dataPage.page.lede.rest")}`}
          facts={facts}
          sampleNote={sampleData ? t("dataPage.page.sampleNote") : undefined}
          globe={
            <GlobePanel
              markers={markers}
              credit={blueMarble ? { text: "NASA Blue Marble", url: blueMarble.source.url } : undefined}
            />
          }
        />

        <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8 pb-24">
          <nav aria-label={t("dataPage.page.onThisPage")} className="flex flex-wrap items-center gap-2 py-6 md:py-9">
            <span className="eyebrow mr-3">{t("dataPage.page.onThisPage")}</span>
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
                id={copy[group].id}
                eyebrow={copy[group].eyebrow}
                title={copy[group].title}
                lede={copy[group].lede}
              >
                <DatasetList items={groups[group]} axis={registry.axis} label={copy[group].title} />
                {group === "other" && registry.references.length > 0 ? (
                  <div className="mt-12">
                    <h3 className="text-h4">{t("dataPage.refs.title")}</h3>
                    <p className="mb-4 mt-1 max-w-[60ch] text-body text-loam-2">{t("dataPage.refs.lede")}</p>
                    <ReferenceList items={registry.references} />
                  </div>
                ) : null}
              </Section>
            ))}

            {liveServices > 0 ? (
              <Section
                id="live"
                wide
                eyebrow={t("dataPage.live.eyebrow")}
                title={t("dataPage.live.title")}
                lede={t("dataPage.live.lede")}
              >
                <LiveServices datasets={all} fieldCount={fields.length} />
              </Section>
            ) : null}

            <Section
              id="scale"
              eyebrow={t("dataPage.scale.eyebrow")}
              title={t("dataPage.scale.title")}
              lede={t("dataPage.scale.lede")}
            >
              <ResolutionScale datasets={all} fieldAcres={fieldAcres} />
            </Section>

            <Section
              id="planting"
              eyebrow={t("dataPage.planting.eyebrow")}
              title={t("dataPage.planting.title")}
              lede={t("dataPage.planting.lede")}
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
              eyebrow={t("dataPage.limits.eyebrow")}
              title={t("dataPage.limits.title")}
              lede={t("dataPage.limits.lede")}
            >
              <Limits reading={reading} />
            </Section>

            <HondurasShowcase field={honduras ?? null} />

            <Section
              id="glossary"
              eyebrow={t("dataPage.glossary.eyebrow")}
              title={t("dataPage.glossary.title")}
              lede={t("dataPage.glossary.lede")}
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
