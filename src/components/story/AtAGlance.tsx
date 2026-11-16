// "At a glance": a strip of three or four key figures between the field's header and the crop
// history. Each is one headline number from a finding's own chart data, large, in the sans face, with
// its unit on a line of its own, a risk chip and a footnote of context, and links to the full card further down
// (#finding-<id>). Nothing is invented: the figures come from figures.ts, which reads the same data
// the cards draw, and a finding with no usable number is left out quietly. Server component.

import { RISK_FILL } from "@/components/shared/RiskLevel";
import { riskPhrase } from "@/components/shared/format";
import { keyFigures, type KeyFigure } from "@/components/story/figures";
import type { LoadedField } from "@/lib/content";
import type { Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { makeT } from "@/lib/i18n/translate";

const HEADING_ID = "story-glance";

/** Literal class names so Tailwind sees them: one column per figure shown. */
const COLUMNS = ["", "grid-cols-1", "grid-cols-2", "grid-cols-1 sm:grid-cols-3", "grid-cols-2 lg:grid-cols-4"];

/** "High risk" in the risk colour: the word first, the colour second. A bare "High" would say nothing out of context. */
function RiskChip({ level, locale }: { level: NonNullable<KeyFigure["level"]>; locale: Locale }) {
  return (
    <span className={`inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-[12px] font-medium leading-none ${RISK_FILL[level]}`}>
      {riskPhrase(level, locale)}
    </span>
  );
}

export async function AtAGlance({ field }: { field: LoadedField }) {
  const locale = await getLocale();
  const t = makeT(locale);
  const figures = keyFigures(field, 4, locale);
  if (figures.length === 0) return null;

  return (
    <section aria-labelledby={HEADING_ID}>
      <h2 id={HEADING_ID} className="eyebrow">
        {t("story.glance")}
      </h2>
      <ul className={`mt-3 grid gap-px overflow-hidden rounded-card border border-line bg-line shadow-card ${COLUMNS[figures.length]}`}>
        {figures.map((f) => (
          <li key={f.id} className="@container grid min-w-0 bg-paper">
            <a
              href={`#finding-${f.id}`}
              className="flex h-full min-w-0 flex-col gap-3 p-4 text-loam sm:p-6 no-underline transition-colors duration-150 hover:bg-teal-soft/50 focus-visible:-outline-offset-2"
            >
              {/* In a narrow tile (two across on a phone) the risk chip sits under the label, so the label is
                  never cut; from 13.5rem up it sits beside it, as before. The stacked row keeps the height of a
                  label plus a chip, so the value rows still line up across tiles that have no chip. */}
              <span className="flex min-h-[3.25rem] flex-col items-start gap-1.5 @min-[13.5rem]:min-h-6 @min-[13.5rem]:flex-row @min-[13.5rem]:items-center @min-[13.5rem]:justify-between @min-[13.5rem]:gap-3">
                <span className="text-[14px] font-medium text-loam-2 @min-[13.5rem]:truncate">{f.label}</span>
                {f.level ? <RiskChip level={f.level} locale={locale} /> : null}
              </span>
              {/* Value over unit, every tile the same height: the value row is as tall as a 44 px figure,
                  so a worded value ("No clear trend") sits on the same line, and the unit and the footnote
                  start in the same place across the strip. */}
              <span className="flex flex-col gap-1">
                <span className="flex min-h-[44px] items-end">
                  <span
                    className={`font-sans font-medium tabular-nums text-loam ${
                      /\d/.test(f.value) ? "text-[clamp(1.875rem,1.2rem+2.8vw,2.75rem)] leading-none tracking-[-0.03em]" : "text-h3"
                    }`}
                  >
                    {f.value}
                  </span>
                </span>
                <span className="block min-h-[1.5rem] text-small text-loam-2">{f.unit}</span>
              </span>
              {f.detail ? <span className="mt-auto line-clamp-2 text-caption text-muted @max-[13.5rem]:line-clamp-3">{f.detail}</span> : null}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
