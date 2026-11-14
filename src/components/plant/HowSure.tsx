// "How sure are we?": a native <details>. It quotes the model note from the field data, the
// selected day's past-seasons line (only when the data has one), says where the forecast comes
// from, and ends with the honest line: this is a forecast and the grower decides.

import { pastSeasonReasons } from "@/components/plant/planting";
import { CARD_CLASS } from "@/components/shared/Card";
import { formatDay } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import { EmptyState } from "@/components/shared/States";
import type { Glossary, PlantingDay } from "@/lib/types";

const SUBHEAD = "font-display text-[15px] font-semibold tracking-tight text-loam";

// Plain reading of the score, used when the note names it and the glossary has no entry yet.
// A Brier skill score compares the model's chances with a baseline's: above 0 is better than the
// baseline, 1 is a perfect forecast.
const BRIER_PLAIN =
  "A Brier skill score compares the model's chances with a simple baseline. Above 0 means the model was closer to what happened than the baseline; 1 would be a perfect forecast.";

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
  const brier = /brier/i.test(modelNote) ? (glossary["brier-skill-score"]?.plain ?? BRIER_PLAIN) : null;

  return (
    <details className={`group ${CARD_CLASS}`}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-card! px-5 py-4 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block font-display text-[19px] font-semibold leading-tight tracking-tight text-loam">How sure are we?</span>
          <span className="mt-0.5 block text-[14px] text-muted">The model note, past seasons and where the forecast comes from</span>
        </span>
        <Icon name="chevronDown" className="text-loam-2 transition-transform duration-150 group-open:rotate-180" />
      </summary>

      <div className="space-y-5 border-t border-line px-5 pb-5 pt-4 text-[15px] leading-normal text-loam-2">
        <div>
          <h3 className={SUBHEAD}>Model note from your field data</h3>
          {modelNote ? (
            <>
              <blockquote className="mt-2 border-l-2 border-sage ps-3.5 text-loam">{modelNote}</blockquote>
              {brier ? <p className="mt-2 text-[14px]">{brier}</p> : null}
              {isSample ? (
                <p className="mt-2 text-[14px]">
                  This field file is marked as sample data, so the note is quoted as written and is not a measured result yet.
                </p>
              ) : null}
            </>
          ) : (
            <EmptyState className="mt-2">The field data has no model note, so we cannot say how the model was checked.</EmptyState>
          )}
        </div>

        <div>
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

        <div>
          <h3 className={SUBHEAD}>Where the forecast comes from</h3>
          <p className="mt-2">{forecastSentence}</p>
          <p className="mt-2">
            The risk levels come from the planting model saved with your field data. They do not change with the live
            forecast.
          </p>
        </div>

        <p className="rounded-control bg-sage-soft px-3.5 py-3 text-loam">
          This is a forecast, not a promise. Satellites see kilometres, not your fence line: check the seedbed yourself,
          talk it over with your extension agent, and decide what is right for your field.
        </p>
      </div>
    </details>
  );
}
