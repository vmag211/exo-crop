// One strategy on /honduras. Left: name, summary, two-year season bars (Choluteca windows), the
// seven scores. Right: the five-part explanation. The strategy that is already what you grow now
// is labelled, and the others show how each score differs from it. Server-safe.

import { FivePart } from "@/components/rotation/FivePart";
import { CARD_CLASS } from "@/components/shared/Card";
import { Icon } from "@/components/shared/Icon";
import { SEASON_BARS_NOTE, SeasonBars } from "@/components/shared/SeasonBars";
import type { Planting, Strategy } from "@/lib/types";

import { PlantingNote } from "./PlantingNote";
import { ScoreRows } from "./ScoreRows";

export const EXPERT_LABEL = "your local extension technician";

export function StrategyCard({
  strategy,
  current,
  planting,
}: {
  strategy: Strategy;
  /** The strategy marked isCurrent, for comparison; undefined when this card is that strategy. */
  current?: Strategy;
  /** Shown only when it is for this strategy's crop. */
  planting?: Planting | null;
}) {
  const headingId = `strategy-${strategy.id}`;
  const sequence = Array.isArray(strategy.sequence) ? strategy.sequence : [];
  const showPlanting =
    !!planting && sequence.some((crop) => crop.trim().toLowerCase() === planting.crop.trim().toLowerCase());

  return (
    <article aria-labelledby={headingId} className={`${CARD_CLASS} grid grid-cols-[minmax(380px,440px)_minmax(0,1fr)]`}>
      <div className="flex flex-col gap-6 border-r border-line p-7">
        <header>
          <span
            className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium ${
              strategy.isCurrent ? "bg-sage-soft text-loam" : "border border-line bg-oat text-loam-2"
            }`}
          >
            {strategy.isCurrent ? <Icon name="leaf" size={16} /> : null}
            {strategy.isCurrent ? "What you grow now" : "Option to consider"}
          </span>
          <h3 id={headingId} className="mt-3 text-[26px] leading-[1.15]">
            {strategy.name}
          </h3>
          {strategy.summary ? <p className="mt-2 text-[16px] text-loam-2">{strategy.summary}</p> : null}
        </header>

        <div>
          <p className="mb-2 font-display text-[17px] font-semibold tracking-tight text-loam">Over two years</p>
          <SeasonBars sequence={sequence} region="choluteca" size="md" />
          <p className="mt-2 text-[13px] text-muted">{SEASON_BARS_NOTE}</p>
        </div>

        <div>
          <p className="font-display text-[17px] font-semibold tracking-tight text-loam">How it scores</p>
          <p className="mb-3.5 mt-0.5 text-[13px] text-muted">
            Out of 100, higher is better.
            {current ? ` The thin line marks ${current.name.toLowerCase()}, what you grow now.` : ""}
          </p>
          <ScoreRows scores={strategy.scores} baseline={current?.scores} baselineName={current?.name} />
        </div>

        {showPlanting && planting ? <PlantingNote planting={planting} /> : null}
      </div>

      <div className="min-w-0 p-8">
        <FivePart strategy={strategy} headingLevel={3} expertLabel={EXPERT_LABEL} />
      </div>
    </article>
  );
}
