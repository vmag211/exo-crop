// The sixth cell of the findings grid: where the story hands over to Compare. It names the
// rotations the field file holds (what you grow now first) and ends with the primary button.
// Sage panel, not a white card, so it reads as the next step rather than a sixth finding.

import { Suspense } from "react";

import { CROP_STYLES } from "@/components/shared/crops";
import { Icon } from "@/components/shared/Icon";
import { CompareLink, CompareLinkStatic } from "@/components/story/CompareLink";
import { countWord, sequenceKinds, strategiesOf } from "@/components/story/story-data";
import type { LoadedField } from "@/lib/content";

const HEADING_ID = "story-next";

/** The crops of one rotation as a small calendar chip of their colours, in order. Decoration beside the name. */
function SequenceBar({ sequence }: { sequence: readonly string[] }) {
  const kinds = sequenceKinds(sequence);
  if (kinds.length === 0) return <span aria-hidden="true" className="w-24 shrink-0" />;
  return (
    <span aria-hidden="true" className="flex h-5 w-24 shrink-0 gap-px overflow-hidden rounded-[5px] border border-loam/15 bg-paper">
      {kinds.map((kind, i) => (
        <span key={i} className={`flex-1 ${kind ? CROP_STYLES[kind].fillClass : "bg-paper"}`} />
      ))}
    </span>
  );
}

/** One sentence on what Compare holds for this field, counted from the field file. */
function lead(total: number, others: number, hasCurrent: boolean): string {
  if (total === 0) return "We have no rotations for this field yet. The compare screen says what is missing.";
  if (hasCurrent && others > 0) {
    const noun = others === 1 ? "rotation" : "rotations";
    return `Compare what you grow now with ${countWord(others)} other ${noun} for this field, ranked by what matters most to you.`;
  }
  if (total === 1) return "One rotation is ready for this field.";
  return `${countWord(total, true)} rotations are ready for this field, ranked by what matters most to you.`;
}

export function NextStep({ field }: { field: LoadedField }) {
  const strategies = strategiesOf(field);
  const current = strategies.filter((s) => s.isCurrent === true);
  const others = strategies.filter((s) => s.isCurrent !== true);
  const ordered = [...current, ...others];

  return (
    <section aria-labelledby={HEADING_ID} className="flex min-w-0 flex-col rounded-card border border-sage/70 bg-sage-soft p-6">
      <p className="flex items-center gap-2 text-[15px] font-medium text-field-green">
        <Icon name="compare" />
        Next step
      </p>
      <h3 id={HEADING_ID} className="mt-3 text-[22px]">
        See what a different rotation would change
      </h3>
      <p className="mt-2 text-loam-2">{lead(strategies.length, others.length, current.length > 0)}</p>

      {ordered.length > 0 ? (
        // The rows share whatever height the grid gives this panel (it matches the card beside it),
        // so the list fills the panel and the button stays at the bottom.
        <ul className="mt-5 flex flex-1 flex-col divide-y divide-sage/70 border-y border-sage/70">
          {ordered.map((s) => (
            <li key={s.id} className="flex flex-1 items-center gap-3 py-2.5">
              <SequenceBar sequence={s.sequence} />
              <div className="min-w-0 flex-1 leading-snug">
                <p className="text-[17px] font-medium text-loam">{s.name}</p>
                {s.isCurrent === true ? <p className="mt-0.5 text-[13px] text-loam-2">What you grow now</p> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-auto flex pt-6">
        <Suspense fallback={<CompareLinkStatic fieldId={field.id} />}>
          <CompareLink fieldId={field.id} />
        </Suspense>
      </div>
    </section>
  );
}
