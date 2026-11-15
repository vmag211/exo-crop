// "What stands out": up to three of the NASA findings, the ones with the highest risk first, as
// small tiles between the field's header and the crop history. Each tile is the finding's own
// headline sentence and risk word, and a link to its full card further down (#finding-<id>).
// Nothing is computed here: every string comes from the field file, and a finding the file does
// not carry is simply left out. Server component.

import { CARD_CLASS } from "@/components/shared/Card";
import { Icon } from "@/components/shared/Icon";
import { RiskLevel } from "@/components/shared/RiskLevel";
import { FindingTopicIcon } from "@/components/story/FindingCard";
import { FINDING_NAME, FINDING_ORDER, findingsOf } from "@/components/story/story-data";
import type { LoadedField } from "@/lib/content";
import type { Finding, FindingId, RiskLevel as Level } from "@/lib/types";

const HEADING_ID = "story-glance";
const MAX_TILES = 3;

/** High first, then medium, then everything else (low, or no level on file). */
const RANK: Record<Level, number> = { high: 0, medium: 1, low: 2 };

function rankOf(finding: Finding): number {
  return finding.level !== undefined && finding.level in RANK ? RANK[finding.level] : 3;
}

/** Literal class names so Tailwind sees them: one column per tile shown. */
const COLUMNS = ["", "grid-cols-1", "grid-cols-2", "grid-cols-3"];

/** The first sentence of a headline ("Your field is bare November to April. Bare soil ..." -> the first). */
function firstSentence(text: unknown): string {
  if (typeof text !== "string") return "";
  const trimmed = text.trim();
  const match = trimmed.match(/^[\s\S]+?[.!?](?=\s+[A-Z]|$)/);
  return match ? match[0] : trimmed;
}

/** The findings to show: one per id, ordered by risk and then by the story's own order. */
function pickFindings(field: LoadedField): Finding[] {
  const byId = new Map<FindingId, Finding>();
  for (const finding of findingsOf(field)) if (!byId.has(finding.id)) byId.set(finding.id, finding);
  const inOrder = FINDING_ORDER.flatMap((id) => byId.get(id) ?? []);
  return inOrder.sort((a, b) => rankOf(a) - rankOf(b)).slice(0, MAX_TILES);
}

export function AtAGlance({ field }: { field: LoadedField }) {
  const picked = pickFindings(field);
  if (picked.length === 0) return null;

  return (
    <section aria-labelledby={HEADING_ID}>
      <h2 id={HEADING_ID} className="text-[17px]">
        What stands out
      </h2>
      <ul className={`mt-3 grid gap-6 ${COLUMNS[picked.length]}`}>
        {picked.map((finding) => {
          const headline = firstSentence(finding.headline);
          return (
            <li key={finding.id} className="grid min-w-0">
              <a
                href={`#finding-${finding.id}`}
                className={`${CARD_CLASS} flex flex-col gap-2 p-4 text-loam no-underline transition-colors duration-150 hover:border-sage hover:bg-sage-soft/40`}
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2.5 text-[14px] font-medium text-loam-2">
                    <FindingTopicIcon id={finding.id} />
                    <span className="truncate">{FINDING_NAME[finding.id]}</span>
                  </span>
                  {finding.level !== undefined && finding.level in RANK ? (
                    <RiskLevel level={finding.level} className="shrink-0" />
                  ) : null}
                </span>
                {headline ? <span className="block text-[15px] leading-snug">{headline}</span> : null}
                {finding.confidence === "low" ? (
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
                    <Icon name="info" size={16} />
                    Low confidence
                  </span>
                ) : null}
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
