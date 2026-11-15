// One rotation, explained: a white sheet (max 860 px) with the rotation's name, its two-year season
// bars, the actions, the seven scores and the five-part explanation. Server component; the parts
// that read ?scenario= or the clipboard are small client components (RotationActions,
// RotationScores, ShareLinkButton), each inside its own Suspense boundary.

import { FivePart } from "@/components/rotation/FivePart";
import { BackToCompare, RotationActions } from "@/components/rotation/RotationActions";
import { RotationScores } from "@/components/rotation/RotationScores";
import { CropLegend } from "@/components/shared/CropSwatch";
import { formatAcres } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import { drySpellRisk } from "@/components/shared/riskStrip";
import { SEASON_BARS_NOTE, SeasonBars } from "@/components/shared/SeasonBars";
import { layoutSeasons, type Region } from "@/components/shared/seasons";
import { EmptyState } from "@/components/shared/States";
import type { FieldScenarios, LoadedField } from "@/lib/content";
import type { Glossary, Strategy, StrategyScores } from "@/lib/types";

export type RotationSheetProps = {
  field: LoadedField;
  strategy: Strategy;
  glossary: Glossary;
  /** This field's what-if scores (scenario key -> strategy id -> scores), from loadFieldScenarios. */
  scenarios?: FieldScenarios;
};

const INCOME_NOTE_US =
  "Income uses USDA NASS prices received in North Carolina (5-year marketing-year average) times yield. It is gross revenue, not profit.";
const INCOME_NOTE_PLAIN = "Income is gross revenue, not profit.";

const SECTION_RULE = "mt-9 border-t border-line pt-9";

/**
 * The rotation's name with each hyphenated word ("double-crop") kept whole, so a line never breaks
 * inside it. The split pattern has one capture group, so every odd piece is a compound word.
 */
function NoBreakName({ name }: { name: string }) {
  return (
    <>
      {name.split(/([A-Za-z]+(?:[-\u2013][A-Za-z]+)+)/).map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="whitespace-nowrap">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

export function RotationSheet({ field, strategy, glossary, scenarios }: RotationSheetProps) {
  const region: Region = field.id === "choluteca" || field._meta?.coarse ? "choluteca" : "piedmont";
  const hasSequence = Array.isArray(strategy.sequence) && strategy.sequence.length > 0;
  const kinds = hasSequence ? Array.from(new Set(layoutSeasons(strategy.sequence, region).segments.map((s) => s.kind))) : [];
  const acres = formatAcres(field.acres);
  const summary = typeof strategy.summary === "string" ? strategy.summary.trim() : "";

  const scenarioScores: Record<string, StrategyScores> = {};
  for (const [key, byStrategy] of Object.entries(scenarios ?? {})) {
    const scores = byStrategy[strategy.id];
    if (scores) scenarioScores[key] = scores;
  }

  return (
    <article aria-labelledby="rotation-title" className="mx-auto w-full max-w-[860px]">
      <div className="mb-3">
        <BackToCompare fieldId={field.id} />
      </div>

      <div className="rounded-card border border-line bg-paper p-10 shadow-card">
        <header>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {strategy.isCurrent ? (
              <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-sage-soft pl-2.5 pr-3 text-[13px] font-medium text-loam">
                <Icon name="leaf" size={16} className="text-field-green" />
                What you grow now
              </span>
            ) : (
              <span className="inline-flex h-7 items-center rounded-full border border-line px-3 text-[13px] font-medium text-loam-2">
                A rotation to consider
              </span>
            )}
            <span className="text-[14px] text-muted">
              {field.name}
              {acres ? (
                <>
                  {" · "}
                  <span className="figure">{acres}</span>
                </>
              ) : null}
            </span>
          </div>
          <h1 id="rotation-title" className="mt-4 font-display text-[34px] font-semibold">
            <NoBreakName name={strategy.name} />
          </h1>
          {summary ? <p className="mt-3 max-w-[58ch] text-[18px] leading-[1.55] text-loam-2">{summary}</p> : null}
        </header>

        <section aria-labelledby="rotation-seasons" className="mt-8">
          <h2 id="rotation-seasons" className="font-display text-[22px] font-semibold">
            A typical two-year calendar
          </h2>
          <p className="mt-1 text-[15px] text-loam-2">
            Month by month: what is growing and when the soil is bare, drawn from typical planting windows for this area, not measured on your field.
          </p>
          {hasSequence ? (
            <div className="mt-4">
              <SeasonBars sequence={strategy.sequence} region={region} size="lg" risk={drySpellRisk(field) ?? undefined} />
              <CropLegend kinds={kinds} className="mt-3" />
              <p className="mt-2 text-[13px] text-muted">{SEASON_BARS_NOTE}</p>
            </div>
          ) : (
            <EmptyState className="mt-4">This rotation has no crop order on file, so we can&rsquo;t draw its seasons.</EmptyState>
          )}
        </section>

        <div className="mt-8">
          <RotationActions fieldId={field.id} strategyName={strategy.name} />
        </div>

        <div className={SECTION_RULE}>
          <RotationScores
            fieldId={field.id}
            strategyId={strategy.id}
            scores={strategy.scores}
            scenarioScores={scenarioScores}
            incomeNote={region === "choluteca" ? INCOME_NOTE_PLAIN : INCOME_NOTE_US}
          />
        </div>

        <div className={SECTION_RULE}>
          <FivePart strategy={strategy} glossary={glossary} />
        </div>
      </div>
    </article>
  );
}
