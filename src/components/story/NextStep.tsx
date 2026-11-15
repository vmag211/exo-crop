// The band that ends the field story: where it hands over to Compare. Deep teal with white text, so
// it reads as the next step and not as a sixth finding. It names the rotations the field file holds
// (what you grow now first) and ends with the inverse button. The Choluteca field also links on to
// the Honduras story.

import Link from "next/link";
import { Suspense } from "react";

import { buttonClass } from "@/components/shared/Button";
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
    <span aria-hidden="true" className="flex h-5 w-24 shrink-0 gap-px overflow-hidden rounded-[5px] border border-paper/30 bg-paper">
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
    return `Compare what you grow now with ${countWord(others)} other ${noun} for your field, ranked by what matters most to you.`;
  }
  if (total === 1) return "One rotation is ready for your field.";
  return `${countWord(total, true)} rotations are ready for your field, ranked by what matters most to you.`;
}

export function NextStep({ field }: { field: LoadedField }) {
  const strategies = strategiesOf(field);
  const current = strategies.filter((s) => s.isCurrent === true);
  const others = strategies.filter((s) => s.isCurrent !== true);
  const ordered = [...current, ...others];
  const isHonduras = field.id === "choluteca";

  return (
    <section
      aria-labelledby={HEADING_ID}
      className={`on-dark grid items-center gap-8 rounded-card bg-teal-deep p-6 shadow-lift sm:p-10 md:gap-12 ${
        ordered.length > 0 ? "grid-cols-1 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]" : "grid-cols-1"
      }`}
    >
      <div className="min-w-0">
        <p className="eyebrow">Next step</p>
        <h2 id={HEADING_ID} className="mt-3 text-h2 text-on-dark">
          Now compare rotations for your field
        </h2>
        <p className="mt-3 max-w-[48ch] text-body text-on-dark-muted">{lead(strategies.length, others.length, current.length > 0)}</p>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Suspense fallback={<CompareLinkStatic fieldId={field.id} variant="inverse" />}>
            <CompareLink fieldId={field.id} variant="inverse" />
          </Suspense>
        </div>

        {isHonduras ? (
          <p className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-paper/15 pt-5 text-small text-on-dark-muted">
            <span>This field is our worked example for the dry corridor of Honduras.</span>
            <Link href="/honduras" className={buttonClass("ghost-inverse", "sm", "gap-1.5")}>
              Read the Honduras story
              <Icon name="arrowUpRight" size={16} />
            </Link>
          </p>
        ) : null}
      </div>

      {ordered.length > 0 ? (
        <ul className="min-w-0 divide-y divide-paper/15 border-y border-paper/15">
          {ordered.map((s) => (
            <li key={s.id} className="flex items-center gap-4 py-3.5">
              <SequenceBar sequence={s.sequence} />
              <div className="min-w-0 flex-1 leading-snug">
                <p className="text-[17px] font-medium text-on-dark">{s.name}</p>
                {s.isCurrent === true ? <p className="eyebrow mt-1">What you grow now</p> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
