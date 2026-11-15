// Welcome: find your field (docs/fable-build-prompt.md section 5.1).
// Server component: loads the demo fields from the frozen JSON in data/ (offline, no live calls),
// renders the example-field cards as plain links, and hands the demo fields to the client-side
// search (FindField), which owns every piece of search state.

import Link from "next/link";

import { EmptyState } from "@/components/shared/States";
import { PreloadEarth } from "@/components/globe/PreloadEarth";
import { buttonClass } from "@/components/shared/Button";
import { CARD_CLASS } from "@/components/shared/Card";
import { Footer } from "@/components/shared/Footer";
import { Header } from "@/components/shared/Header";
import { Icon } from "@/components/shared/Icon";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { ExampleFields, ExampleLegend, type ExampleField } from "@/components/welcome/ExampleFields";
import { FindField } from "@/components/welcome/FindField";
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
    const index = await loadFieldIndex();
    return Array.isArray(index) ? index.filter((summary) => typeof summary?.id === "string") : [];
  } catch {
    return [];
  }
}

async function safeField(id: string): Promise<LoadedField | null> {
  try {
    return await loadField(id);
  } catch {
    return null;
  }
}

export default async function WelcomePage() {
  const index = await safeIndex();
  const fields = await Promise.all(index.map((summary) => safeField(summary.id)));
  const examples: ExampleField[] = index.map((summary, i) => ({ summary, field: fields[i] }));
  // The rotation label comes from the field file first, as on the cards below, so the two lists agree.
  const demoFields = examples.map(({ summary, field }) => ({
    ...summary,
    rotationLabel: field?.rotation?.label ?? summary.rotationLabel,
    acres: field?.acres,
  }));

  const source = cropHistorySource(examples);

  return (
    <>
      <Header changeField={false} />
      <main className="mx-auto w-full max-w-[1600px] flex-1 px-8 pb-16 pt-6">
        <FindField demoFields={demoFields} />

        <section id="examples" aria-labelledby="examples-heading" className="mt-10 scroll-mt-24">
          <div className="flex items-end justify-between gap-8">
            <div>
              <h2 id="examples-heading" className="font-display text-[28px] font-semibold tracking-tight">
                Or try an example field
              </h2>
              <p className="mt-1.5 max-w-xl text-[17px] text-loam-2">Each one opens the full tool. No search needed.</p>
            </div>
            <ExampleLegend examples={examples} />
          </div>

          <div className="mt-6">
            {examples.length > 0 ? (
              <ExampleFields examples={examples} />
            ) : (
              <EmptyState>The example fields could not be loaded, so there is nothing to show here yet.</EmptyState>
            )}
          </div>

          <SourceCaption
            className="mt-4"
            sources={source ? [source] : []}
            note="Crop history shows the crop grown each year."
          />
        </section>

        <section aria-labelledby="honduras-heading" className="mt-10">
          <div className={`${CARD_CLASS} flex items-center justify-between gap-8 p-6`}>
            <div>
              <h2 id="honduras-heading" className="font-display text-[22px] font-semibold tracking-tight">
                Where it goes next: maize growers in Choluteca, Honduras
              </h2>
              <p className="mt-1.5 max-w-xl text-[17px] text-loam-2">
                The same method, with coarser data, for maize growers in the dry corridor.
              </p>
            </div>
            <Link href="/honduras" className={`${buttonClass("secondary")} shrink-0`}>
              See the Honduras page
              <Icon name="arrowRight" />
            </Link>
          </div>
        </section>
      </main>
      <PreloadEarth />
      <Footer>
        <p>Addresses matched with the US Census Geocoder.</p>
      </Footer>
    </>
  );
}
