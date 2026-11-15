// The landing page: a dark teal hero with the Earth, then (once you scroll) a cream page of
// sections: how it works, the evidence for one field, the Honduras sample case, find your field, the
// example fields, the NASA datasets and a closing call to action.
// Server component: it reads the frozen JSON in data/ (offline, no live calls) and hands plain data
// to the sections. The only client pieces are the Earth, the sticky bar and the search.

import { preload } from "react-dom";

import { buildRegistry } from "@/components/data-page/registry";
import { PreloadEarth } from "@/components/globe/PreloadEarth";
import { EARTH_CREDIT, EARTH_SRC } from "@/components/globe/earth";
import { ClosingCta } from "@/components/landing/ClosingCta";
import { DatasetsSection } from "@/components/landing/Datasets";
import { EvidenceSection } from "@/components/landing/Evidence";
import { Hero } from "@/components/landing/Hero";
import { HondurasCase } from "@/components/landing/HondurasCase";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { LandingNav } from "@/components/landing/LandingNav";
import { StickyBar } from "@/components/landing/StickyBar";
import { buildLandingMarkers } from "@/components/landing/markers";
import { Footer } from "@/components/shared/Footer";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { EmptyState } from "@/components/shared/States";
import { fieldHref } from "@/components/shared/nav";
import { ExampleFields, ExampleLegend, type ExampleField } from "@/components/welcome/ExampleFields";
import { FindField } from "@/components/welcome/FindField";
import { getLocale, getT } from "@/lib/i18n/server";
import { loadField, loadFieldIndex, type LoadedField } from "@/lib/content";
import type { FieldIndex, Source } from "@/lib/types";

/** The crop-history source, taken from the field files themselves (never typed in here). */
function cropHistorySource(examples: readonly ExampleField[]): Source | null {
  for (const { field } of examples) {
    const findings = Array.isArray(field?.findings) ? field.findings : [];
    for (const finding of findings) {
      const hit = Array.isArray(finding?.sources)
        ? finding.sources.find((s) => /cropland data layer/i.test(s?.dataset ?? ""))
        : undefined;
      if (hit) return hit;
    }
  }
  return null;
}

/** The front door must not go down because one field file is missing, malformed or half-written. */
async function safeIndex(): Promise<FieldIndex> {
  try {
    const index = await loadFieldIndex(await getLocale());
    return Array.isArray(index) ? index.filter((summary) => typeof summary?.id === "string") : [];
  } catch {
    return [];
  }
}

async function safeField(id: string): Promise<LoadedField | null> {
  try {
    return await loadField(id, await getLocale());
  } catch {
    return null;
  }
}

export default async function WelcomePage() {
  // Start fetching the Earth picture now, at high priority: the hero's globe is the first thing seen.
  preload(EARTH_SRC, { as: "image", fetchPriority: "high" });
  const t = await getT();
  const locale = await getLocale();

  const index = await safeIndex();
  const [fields, choluteca] = await Promise.all([
    Promise.all(index.map((summary) => safeField(summary.id))),
    // The Honduras sample case is not in the index by design: it is not a USDA field.
    safeField("choluteca"),
  ]);
  const examples: ExampleField[] = index.map((summary, i) => ({ summary, field: fields[i] }));
  // The rotation label comes from the field file first, as on the cards below, so the two lists agree.
  const demoFields = examples.map(({ summary, field }) => ({
    ...summary,
    rotationLabel: field?.rotation?.label ?? summary.rotationLabel,
    acres: field?.acres,
  }));

  const loaded = fields.filter((f): f is LoadedField => f !== null);
  const everyLoaded = choluteca ? [...loaded, choluteca] : loaded;
  // The evidence section tells one field's story: the Union County corn field if it loaded, else the first that did.
  const showcase = loaded.find((f) => f.id === "union-corn") ?? loaded[0] ?? null;

  const markers = buildLandingMarkers(index, choluteca, t);
  // The first year of the NASA record, read from the Source objects the field files cite (never typed in).
  const nasaStarts = buildRegistry(everyLoaded)
    .groups.nasa.flatMap((dataset) => (dataset.fromData && dataset.span ? [dataset.span.start] : []));
  const since = nasaStarts.length > 0 ? Math.min(...nasaStarts) : null;
  const exampleHref = index[0] ? fieldHref(index[0].id, { fromWelcome: true }) : null;
  const source = cropHistorySource(examples);

  return (
    <>
      <LandingNav />
      <StickyBar />
      <main id="main" className="flex-1">
        <Hero markers={markers} exampleHref={exampleHref} fieldCount={index.length} recordsSince={since} />

        {/* The cream page rises over the hero's bottom edge. */}
        <div className="relative z-10 -mt-10 rounded-t-[40px] bg-cream">
          <HowItWorks />
          <EvidenceSection field={showcase} />
          <HondurasCase field={choluteca} />
          <FindField demoFields={demoFields} />

          <section id="examples" aria-labelledby="examples-heading" className="scroll-mt-20 pb-20">
            <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10">
              <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end md:gap-8">
                <div>
                  <p className="text-[14px] font-medium text-teal">{t("landing.examples.eyebrow")}</p>
                  <h2
                    id="examples-heading"
                    className="mt-3 font-display text-[clamp(1.75rem,1.15rem+2.5vw,2.5rem)] font-semibold leading-[1.06] tracking-[-0.03em] text-loam"
                  >
                    {t("landing.examples.heading")}
                  </h2>
                  <p className="mt-2 max-w-xl text-[17px] text-loam-2">
                    {t("landing.examples.lede")}
                  </p>
                </div>
                <ExampleLegend examples={examples} />
              </div>

              <div className="mt-8">
                {examples.length > 0 ? (
                  <ExampleFields examples={examples} locale={locale} />
                ) : (
                  <EmptyState title={t("landing.examples.emptyTitle")}>{t("landing.examples.empty")}</EmptyState>
                )}
              </div>

              <SourceCaption
                className="mt-4"
                sources={source ? [source] : []}
                note={t("landing.examples.sourceNote")}
              />
            </div>
          </section>

          <DatasetsSection fields={everyLoaded} />
          <ClosingCta exampleHref={exampleHref} />
        </div>
      </main>
      <PreloadEarth />
      <Footer>
        <p>{t("landing.footer.earth", { credit: EARTH_CREDIT })}</p>
      </Footer>
    </>
  );
}
