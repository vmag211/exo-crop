// "How sure are we?": a native <details>, open from the start and laid out in three columns for a
// full-width card. It quotes the model note from the field data, the selected day's past-seasons
// line (only when the data has one), says where the forecast comes from, and ends with the honest
// line: this is a forecast and the grower decides.

import { pastSeasonReasons } from "@/components/plant/planting";
import { CARD_CLASS } from "@/components/shared/Card";
import { formatDay } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import { EmptyState } from "@/components/shared/States";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import type { Glossary, PlantingDay } from "@/lib/types";

const SUBHEAD = "font-display text-[15px] font-semibold tracking-tight text-loam";

// Plain reading of the score, offered behind "What does this mean?" when the note names it. The
// data glossary has no entry for it yet; once it does, the real entry wins (it is spread last).
const BRIER_ENTRY: Glossary[string] = {
  term: "Brier skill score",
  plain:
    "A score for how close the model's chances came to what happened, compared with a simple baseline: above 0 means better than the baseline, 1 would be perfect.",
};

export function HowSure({
  modelNote,
  isSample,
  day,
  forecastSentence,
  glossary,
}: {
  modelNote: string;
  /** The field file is marked as sample data (`_meta.mock`). */
  isSample: boolean;
  /** The day selected in the calendar. */
  day: PlantingDay;
  /** "Live forecast from ..., fetched ...", "Saved forecast ..." or "Saved with the field data ...". */
  forecastSentence: string;
  glossary: Glossary;
}) {
  const past = pastSeasonReasons(day);
  const withBrier: Glossary = { "brier-skill-score": BRIER_ENTRY, ...glossary };

  return (
    // Open from the start: the model note is the only test result behind the headline, so it is not
    // left behind a click. The grower can still fold it away.
    <details open className={`group ${CARD_CLASS}`}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-card! px-5 py-4 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block font-display text-[19px] font-semibold leading-tight tracking-tight text-loam">How sure are we?</span>
          <span className="mt-0.5 block text-[14px] text-muted">The model note, past seasons and where the forecast comes from</span>
        </span>
        <Icon name="chevronDown" className="text-loam-2 transition-transform duration-150 group-open:rotate-180" />
      </summary>

      <div className="grid grid-cols-3 gap-x-8 gap-y-5 border-t border-line px-5 pb-5 pt-4 text-[15px] leading-normal text-loam-2">
        <div className="min-w-0">
          <h3 className={SUBHEAD}>Model note from your field data</h3>
          {modelNote ? (
            <>
              <blockquote className="mt-2 border-l-2 border-sage ps-3.5 text-loam">{modelNote}</blockquote>
              {/brier/i.test(modelNote) ? (
                <WhatDoesThisMean glossary={withBrier} glossaryKey="brier-skill-score" className="mt-2" />
              ) : null}
              {isSample ? (
                <p className="mt-2">
                  This field file is marked as sample data, so the note is quoted as written and is not a measured result yet.
                </p>
              ) : null}
            </>
          ) : (
            <EmptyState className="mt-2">The field data has no model note, so we cannot say how the model was checked.</EmptyState>
          )}
        </div>

        <div className="min-w-0">
          <h3 className={SUBHEAD}>Past seasons, for {formatDay(day.date)}</h3>
          {past.length > 0 ? (
            <ul className="mt-2 space-y-1.5 text-loam">
              {past.map((reason) => (
                <li key={reason} className="flex gap-2.5">
                  <span aria-hidden="true" className="mt-[9px] size-1.5 shrink-0 rounded-full bg-sage" />
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2">
              The field data gives no past-seasons count for this day, so we do not quote one. Pick another day in the
              calendar to check its reasons.
            </p>
          )}
        </div>

        <div className="min-w-0">
          <h3 className={SUBHEAD}>Where the forecast comes from</h3>
          <p className="mt-2">{forecastSentence}</p>
          <p className="mt-2">
            The risk levels come from the planting model saved with your field data. They do not change with the live
            forecast.
          </p>
        </div>

        <p className="col-span-3 rounded-control bg-sage-soft px-3.5 py-3 text-loam">
          This is a forecast, not a promise. Satellites see kilometres, not your fence line: check the seedbed yourself,
          talk it over with your extension agent, and decide what is right for your field.
        </p>
      </div>
    </details>
  );
}
