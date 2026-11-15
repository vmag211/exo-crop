// "A year in the dry corridor": the five findings told in calendar order, under a 12-month ribbon
// that shows where each one sits. Everything (headlines, charts, sources, months) comes from the
// field file's findings; a finding that is missing shows "Not enough data" and is not marked on
// the ribbon. Server component.

import { CalendarRibbon, type RibbonStep } from "@/components/honduras/CalendarRibbon";
import { Chapter } from "@/components/honduras/Chapter";
import { monthsOf } from "@/components/honduras/findingMonths";
import { SectionHeading } from "@/components/honduras/SectionHeading";
import type { LoadedField } from "@/lib/content";
import type { Finding, FindingId, Glossary } from "@/lib/types";

/** The story in the order the year brings it: dry season, first rains, midsummer drought, the long trend, heat. */
const CHAPTER_ORDER: readonly FindingId[] = ["bare-months", "erosion", "risky-seasons", "water-trend", "frost"];

export function YearStory({ field, glossary }: { field: LoadedField; glossary: Glossary }) {
  const findings: Finding[] = Array.isArray(field.findings)
    ? field.findings.filter((f): f is Finding => !!f && typeof f.id === "string")
    : [];

  const chapters = CHAPTER_ORDER.map((id, i) => {
    const finding = findings.find((f) => f.id === id) ?? null;
    return { id, step: i + 1, anchor: `step-${id}`, finding, marks: finding ? monthsOf(finding) : null };
  });

  const ribbon: RibbonStep[] = chapters.flatMap((c) =>
    c.finding && c.marks ? [{ step: c.step, anchor: c.anchor, headline: c.finding.headline, months: c.marks.months, basis: c.marks.basis }] : [],
  );
  const found = chapters.filter((c) => c.finding).length;

  return (
    <section aria-labelledby="year-title" className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8 pt-16 md:pt-24">
      <SectionHeading
        id="year-title"
        eyebrow="The year, month by month"
        title="A year in the dry corridor"
        lede="Five findings for this plot from NASA POWER and other public data, told in the order the year brings them. Each one names its source; the bare-months finding rests on the usual crop calendar, not a satellite reading."
      />

      <div className="mt-10">
        <CalendarRibbon steps={ribbon} />
      </div>

      <div className="mt-12">
        {chapters.map((c) => (
          <Chapter
            key={c.id}
            step={c.step}
            total={CHAPTER_ORDER.length}
            id={c.id}
            anchor={c.anchor}
            finding={c.finding}
            marks={c.marks}
            field={field}
            glossary={glossary}
          />
        ))}
      </div>
      {found < CHAPTER_ORDER.length ? (
        <p className="mt-2 text-small text-muted">
          {found} of {CHAPTER_ORDER.length} findings are on file for this plot. The others show &ldquo;Not enough
          data&rdquo; above.
        </p>
      ) : null}
    </section>
  );
}
