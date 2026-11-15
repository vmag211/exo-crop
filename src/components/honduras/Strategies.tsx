// "Three ways to farm this plot": the strategies in the field file side by side, what you grow now
// first. Server component. A strategy with no name or id is skipped; fewer than three says so
// plainly; none shows "Not enough data".

import { StrategyCard } from "@/components/honduras/StrategyCard";
import { SectionHeading } from "@/components/honduras/SectionHeading";
import { CROP_KIND_ORDER, type CropKind } from "@/components/shared/crops";
import { CropSwatch } from "@/components/shared/CropSwatch";
import { layoutSeasons } from "@/components/shared/seasons";
import { NotEnoughData } from "@/components/shared/NotEnoughData";
import type { LoadedField } from "@/lib/content";
import type { Glossary, Strategy } from "@/lib/types";

const NUMBER_WORD = ["No", "One", "Two", "Three"] as const;

export function Strategies({ field, glossary }: { field: LoadedField; glossary: Glossary }) {
  const strategies: Strategy[] = Array.isArray(field.strategies)
    ? field.strategies.filter((s) => !!s && typeof s.id === "string" && typeof s.name === "string")
    : [];
  const current = strategies.find((s) => s.isCurrent);
  const ordered = current ? [current, ...strategies.filter((s) => s !== current)] : strategies;

  // The crop colours that appear in the bars below, for the legend.
  const kinds = new Set<CropKind>();
  for (const s of ordered) {
    if (!Array.isArray(s.sequence)) continue;
    for (const seg of layoutSeasons(s.sequence, "choluteca").segments) kinds.add(seg.kind);
  }

  return (
    <section aria-labelledby="strategies-title" className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8 pt-16 md:pt-24">
      <SectionHeading
        id="strategies-title"
        eyebrow="What you could grow"
        title="Three ways to farm this plot"
        lede="What you grow now, and two options, scored the same way. Scores are rough, relative estimates, not forecasts: they show which way each option leans, not what you will harvest."
      />

      {ordered.length > 0 ? (
        <>
          <ul aria-label="Color key for the season bars" className="m-0 mt-8 flex list-none flex-wrap gap-x-5 gap-y-2 p-0">
            {CROP_KIND_ORDER.filter((k) => kinds.has(k)).map((k) => (
              <li key={k}>
                <CropSwatch kind={k} label={k === "corn" ? "Maize" : undefined} />
              </li>
            ))}
          </ul>

          <div className="mt-5 grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 md:gap-6 lg:grid-cols-3">
            {ordered.map((s) => (
              <StrategyCard
                key={s.id}
                fieldId={field.id}
                strategy={s}
                current={s.isCurrent ? undefined : current}
                glossary={glossary}
              />
            ))}
          </div>

          {ordered.length < 3 ? (
            <p className="mt-5 text-small text-muted">
              {NUMBER_WORD[ordered.length] ?? ordered.length} {ordered.length === 1 ? "way is" : "ways are"} on file for this
              plot; Exo Crop compares at least three, including what you grow now.
            </p>
          ) : null}

          <p className="mt-6 max-w-3xl text-small text-muted">
            We have no source for Income and Pests, and no Honduran price data is used, so check those two with your local
            extension technician. Satellites see kilometers, not your fence line: check locally.
          </p>
        </>
      ) : (
        <div className="mt-8">
          <NotEnoughData field={field} part="strategies">
            We have no ways of farming this plot to compare yet.
          </NotEnoughData>
        </div>
      )}
    </section>
  );
}
