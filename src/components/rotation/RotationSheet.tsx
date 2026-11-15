// One rotation, explained: a teal-deep hero band with white text (the eyebrow "Rotation", the name, the
// one-sentence summary and "Back to compare"), then white cards on the cream page: the two-year
// calendar with the actions, the seven scores, and the five numbered parts (01 to 05) with their
// source captions. Server component; the parts that read ?scenario= or the clipboard are small client
// components (RotationActions, RotationScores, ShareLinkButton), each inside its own Suspense boundary.
//
// The field can be a live one analysed on demand, so the rotation may lack a crop order, scores,
// evidence, benefits, gaps or local checks: each part says "Not enough data" and why. The region (which
// season windows and which market note) and the units (acres or hectares) come from fieldInfo(field).

import { FivePart } from "@/components/rotation/FivePart";
import { BackToCompare, RotationActions } from "@/components/rotation/RotationActions";
import { RotationScores } from "@/components/rotation/RotationScores";
import { CARD_CLASS } from "@/components/shared/Card";
import { Chip } from "@/components/shared/Chip";
import { CropLegend } from "@/components/shared/CropSwatch";
import { fieldInfo } from "@/components/shared/fieldMeta";
import { drySpellRisk } from "@/components/shared/riskStrip";
import { SEASON_BARS_NOTE, SeasonBars, seasonWindowsNote } from "@/components/shared/SeasonBars";
import { layoutSeasons } from "@/components/shared/seasons";
import { EmptyState } from "@/components/shared/States";
import { formatArea } from "@/components/shared/units";
import type { FieldScenarios, LoadedField } from "@/lib/content";
import type { Glossary, Strategy, StrategyScores } from "@/lib/types";

export type RotationSheetProps = {
  field: LoadedField;
  strategy: Strategy;
  glossary: Glossary;
  /** This field's what-if scores (scenario key -> strategy id -> scores), from loadFieldScenarios. Empty for a live field. */
  scenarios?: FieldScenarios;
};

const INCOME_NOTE_PIEDMONT =
  "Income uses USDA NASS prices received in North Carolina (5-year marketing-year average) times yield. It is gross revenue, not profit.";
// Outside the Piedmont the prices behind the market score are still North Carolina's: say so.
const INCOME_NOTE_ELSEWHERE =
  "Market score uses North Carolina prices from USDA NASS: treat it as a rough guide here. Income is gross revenue, not profit.";

/**
 * The rotation's name with each hyphenated word ("double-crop") kept whole, so a line never breaks
 * inside it. The split pattern has one capture group, so every odd piece is a compound word.
 */
function NoBreakName({ name }: { name: string }) {
  return (
    <>
      {name.split(/([A-Za-z]+(?:[-–][A-Za-z]+)+)/).map((part, i) =>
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
  const info = fieldInfo(field);
  const region = info.region;
  const hasSequence = Array.isArray(strategy.sequence) && strategy.sequence.length > 0;
  const kinds = hasSequence ? Array.from(new Set(layoutSeasons(strategy.sequence, region, 24, info.seasonShift).segments.map((s) => s.kind))) : [];
  const area = formatArea(field.acres, info.units);
  const summary = typeof strategy.summary === "string" ? strategy.summary.trim() : "";

  const scenarioScores: Record<string, StrategyScores> = {};
  for (const [key, byStrategy] of Object.entries(scenarios ?? {})) {
    const scores = byStrategy?.[strategy.id];
    if (scores) scenarioScores[key] = scores;
  }

  return (
    <article aria-labelledby="rotation-title" className="mx-auto flex w-full max-w-[980px] flex-col gap-6">
      <header className="on-dark rounded-card bg-teal-deep px-5 pb-8 pt-6 text-paper shadow-lift sm:px-10 sm:pb-10 sm:pt-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="eyebrow">Rotation</p>
          <BackToCompare fieldId={field.id} />
        </div>
        <div className="mt-7 flex flex-wrap items-center gap-x-3 gap-y-2">
          {strategy.isCurrent ? (
            <Chip tone="soft" icon="leaf">
              Your current rotation
            </Chip>
          ) : (
            <Chip tone="inverse">A rotation to consider</Chip>
          )}
          <span className="text-small text-on-dark-muted">
            {field.name}
            {area ? (
              <>
                {" · "}
                <span className="figure">{area}</span>
              </>
            ) : null}
          </span>
        </div>
        <h1 id="rotation-title" className="mt-4 text-h1 text-paper">
          <NoBreakName name={strategy.name} />
        </h1>
        {summary ? <p className="mt-4 max-w-[52ch] text-lede text-on-dark-muted">{summary}</p> : null}
      </header>

      <section aria-labelledby="rotation-seasons" className={`${CARD_CLASS} p-10`}>
        <p className="eyebrow">Calendar</p>
        <h2 id="rotation-seasons" className="mt-1 text-h3 text-loam">
          A typical two-year calendar
        </h2>
        <p className="mt-2 max-w-[44em] text-[15px] text-loam-2">
          Month by month: what is growing and when the soil is bare, drawn from typical planting windows for this area, not measured on your field.
        </p>
        {hasSequence ? (
          <div className="mt-5">
            <SeasonBars sequence={strategy.sequence} region={region} seasonShift={info.seasonShift} size="lg" risk={drySpellRisk(field) ?? undefined} />
            <CropLegend kinds={kinds} className="mt-3" />
            <p className="mt-2 text-caption text-muted">
              {SEASON_BARS_NOTE} {seasonWindowsNote(region)}
            </p>
          </div>
        ) : (
          <EmptyState className="mt-5">This rotation has no crop order on file, so we can&rsquo;t draw its seasons.</EmptyState>
        )}

        <div className="mt-8 border-t border-line pt-6">
          <RotationActions fieldId={field.id} strategyName={strategy.name} />
        </div>
      </section>

      <div className={`${CARD_CLASS} p-10`}>
        <RotationScores
          fieldId={field.id}
          strategyId={strategy.id}
          scores={strategy.scores}
          scenarioScores={scenarioScores}
          incomeNote={region === "piedmont" ? INCOME_NOTE_PIEDMONT : INCOME_NOTE_ELSEWHERE}
        />
      </div>

      <div className={`${CARD_CLASS} p-10`}>
        <FivePart strategy={strategy} glossary={glossary} />
      </div>
    </article>
  );
}
