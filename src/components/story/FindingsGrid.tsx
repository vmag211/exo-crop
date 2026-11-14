// The five findings in a two-column grid, always in the same order: bare months, risky seasons,
// water trend, erosion risk, frost window. Each is found by id; a missing one gets a "Not enough
// data" card that says which finding is missing. The sixth cell is the next step (NextStep), so
// five cards never leave a hole and the story ends on the button that opens Compare.

import { Card } from "@/components/shared/Card";
import { EmptyState } from "@/components/shared/States";
import { FindingCard } from "@/components/story/FindingCard";
import { NextStep } from "@/components/story/NextStep";
import { countWord, FINDING_NAME, FINDING_ORDER, FINDING_SHOWS, findingsOf } from "@/components/story/story-data";
import type { LoadedField } from "@/lib/content";
import type { Finding, FindingId, Glossary } from "@/lib/types";

const HEADING_ID = "story-findings";

function intro(ready: number, total: number): string {
  if (ready === 0) return "No findings are ready for this field yet.";
  if (ready === total) return `${countWord(total, true)} findings, each with the data it comes from.`;
  const verb = ready === 1 ? "is" : "are";
  return `${countWord(ready, true)} of ${countWord(total)} findings ${verb} ready for this field. The other cards say what is missing.`;
}

function MissingFinding({ id }: { id: FindingId }) {
  return (
    <Card>
      <h3 className="text-xl">{FINDING_NAME[id]}</h3>
      <EmptyState className="mt-4">
        {`This field's file has no ${FINDING_NAME[id].toLowerCase()} finding, so we cannot show ${FINDING_SHOWS[id]}.`}
      </EmptyState>
    </Card>
  );
}

function NoFindings() {
  const names = FINDING_ORDER.map((id) => FINDING_NAME[id].toLowerCase());
  const listed = `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
  return (
    <Card>
      <EmptyState>{`This field's file has no findings, so there is nothing to show for ${listed}.`}</EmptyState>
    </Card>
  );
}

export function FindingsGrid({ field, glossary }: { field: LoadedField; glossary: Glossary }) {
  const byId = new Map<FindingId, Finding>();
  for (const finding of findingsOf(field)) if (!byId.has(finding.id)) byId.set(finding.id, finding);
  const ready = FINDING_ORDER.filter((id) => byId.has(id)).length;

  return (
    <section aria-labelledby={HEADING_ID}>
      <h2 id={HEADING_ID} className="text-[26px]">
        What we found on your field
      </h2>
      <p className="mt-1.5 text-[15px] text-loam-2">{intro(ready, FINDING_ORDER.length)}</p>

      {/* Each cell is itself a grid so the card inside stretches to the height of its row. */}
      <div className="mt-5 grid grid-cols-2 gap-6">
        {ready === 0 ? (
          <div className="grid min-w-0">
            <NoFindings />
          </div>
        ) : (
          FINDING_ORDER.map((id) => {
            const finding = byId.get(id);
            return (
              <div key={id} className="grid min-w-0">
                {finding ? <FindingCard finding={finding} glossary={glossary} /> : <MissingFinding id={id} />}
              </div>
            );
          })
        )}
        <NextStep field={field} />
      </div>
    </section>
  );
}
