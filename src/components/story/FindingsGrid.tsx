// The five findings in a two-column grid, always in the same order: bare months, risky seasons,
// water trend, erosion risk, frost window. Every one of the five is always on the page: a finding
// the field file does not carry gets a same-size card with its name and "Not enough data" with the
// reason for this field (a live field can lack a finding where a public service has nothing for the
// place). The last card spans both columns, so five cards leave no hole. The band that opens
// Compare (NextStep) follows the grid in StoryView.

import { CARD_CLASS } from "@/components/shared/Card";
import { fieldInfo } from "@/components/shared/fieldMeta";
import { NotEnoughData } from "@/components/shared/NotEnoughData";
import { FindingCard, FindingEyebrow } from "@/components/story/FindingCard";
import { countWord, FINDING_ORDER, FINDING_SHOWS, findingsOf } from "@/components/story/story-data";
import type { LoadedField } from "@/lib/content";
import type { Finding, FindingId, Glossary } from "@/lib/types";

const HEADING_ID = "story-findings";

function intro(ready: number, total: number): string {
  if (ready === 0) return "No findings are ready for this field yet. Each card below says what is missing.";
  if (ready === total) return `${countWord(total, true)} findings, each with the data it comes from.`;
  const verb = ready === 1 ? "is" : "are";
  return `${countWord(ready, true)} of ${countWord(total)} findings ${verb} ready for this field. The other cards say what is missing.`;
}

/** A finding the field file does not carry: same card, same size, and the reason in place of the chart. */
function MissingFinding({ id, field }: { id: FindingId; field: LoadedField }) {
  return (
    <article
      id={`finding-${id}`}
      aria-labelledby={`finding-${id}-title`}
      className={`${CARD_CLASS} flex h-full min-h-[22rem] scroll-mt-36 flex-col p-5 sm:p-6 lg:scroll-mt-24`}
    >
      <div className="flex min-h-7 items-center justify-between gap-3">
        <FindingEyebrow id={id} />
      </div>
      <h3 id={`finding-${id}-title`} className="mt-3 text-h4">
        {`We cannot show ${FINDING_SHOWS[id]} for your field yet.`}
      </h3>
      <NotEnoughData field={field} part={id} className="mt-5" />
    </article>
  );
}

export function FindingsGrid({ field, glossary }: { field: LoadedField; glossary: Glossary }) {
  const byId = new Map<FindingId, Finding>();
  for (const finding of findingsOf(field)) if (!byId.has(finding.id)) byId.set(finding.id, finding);
  const ready = FINDING_ORDER.filter((id) => byId.has(id)).length;
  const units = fieldInfo(field).units;
  const last = FINDING_ORDER.length - 1;

  return (
    <section aria-labelledby={HEADING_ID}>
      <p className="eyebrow">The findings</p>
      <h2 id={HEADING_ID} className="mt-2 text-h2">
        What we found on your field
      </h2>
      <p className="mt-2 text-loam-2">{intro(ready, FINDING_ORDER.length)}</p>

      {/* Each cell is itself a grid so the card inside stretches to the height of its row. */}
      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-5">
        {FINDING_ORDER.map((id, i) => {
          const finding = byId.get(id);
          // An odd count leaves the last card alone on its row: let it take the full width.
          const span = i === last && FINDING_ORDER.length % 2 === 1 ? "md:col-span-2" : "";
          return (
            <div key={id} className={`grid min-w-0 ${span}`}>
              {finding ? <FindingCard finding={finding} glossary={glossary} units={units} /> : <MissingFinding id={id} field={field} />}
            </div>
          );
        })}
      </div>
    </section>
  );
}
