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
import { countWord, FINDING_ORDER, findingShows, findingsOf } from "@/components/story/story-data";
import type { LoadedField } from "@/lib/content";
import type { Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { makeT } from "@/lib/i18n/translate";
import type { Finding, FindingId, Glossary } from "@/lib/types";

const HEADING_ID = "story-findings";

function intro(ready: number, total: number, locale: Locale): string {
  const t = makeT(locale);
  if (ready === 0) return t("story.findings.introNone");
  if (ready === total) return t("story.findings.introAll", { count: countWord(total, true, locale) });
  return t(ready === 1 ? "story.findings.introOne" : "story.findings.introSome", {
    ready: countWord(ready, true, locale),
    total: countWord(total, false, locale),
  });
}

/** A finding the field file does not carry: same card, same size, and the reason in place of the chart. */
async function MissingFinding({ id, field }: { id: FindingId; field: LoadedField }) {
  const locale = await getLocale();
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
        {makeT(locale)("story.findings.cannotShow", { shows: findingShows(id, locale) })}
      </h3>
      <NotEnoughData field={field} part={id} className="mt-5" />
    </article>
  );
}

export async function FindingsGrid({ field, glossary }: { field: LoadedField; glossary: Glossary }) {
  const locale = await getLocale();
  const t = makeT(locale);
  const byId = new Map<FindingId, Finding>();
  for (const finding of findingsOf(field)) if (!byId.has(finding.id)) byId.set(finding.id, finding);
  const ready = FINDING_ORDER.filter((id) => byId.has(id)).length;
  const units = fieldInfo(field, locale).units;
  const last = FINDING_ORDER.length - 1;

  return (
    <section aria-labelledby={HEADING_ID}>
      <p className="eyebrow">{t("story.findings.eyebrow")}</p>
      <h2 id={HEADING_ID} className="mt-2 text-h2">
        {t("story.findings.heading")}
      </h2>
      <p className="mt-2 text-loam-2">{intro(ready, FINDING_ORDER.length, locale)}</p>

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
