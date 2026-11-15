// "At a glance": a strip of three or four key figures between the field's header and the crop
// history. Each is one headline number from a finding's own chart data, in large mono with its
// unit, a one-word risk chip and a line of context, and links to the full card further down
// (#finding-<id>). Nothing is invented: the figures come from figures.ts, which reads the same data
// the cards draw, and a finding with no usable number is left out quietly. Server component.

import { RISK_FILL } from "@/components/shared/RiskLevel";
import { RISK_WORD } from "@/components/shared/format";
import { keyFigures, type KeyFigure } from "@/components/story/figures";
import type { LoadedField } from "@/lib/content";

const HEADING_ID = "story-glance";

/** Literal class names so Tailwind sees them: one column per figure shown. */
const COLUMNS = ["", "grid-cols-1", "grid-cols-2", "grid-cols-3", "grid-cols-4"];

/** "High" in the risk colour: a word first, the colour second. The screen reader hears "High risk". */
function RiskChip({ level }: { level: NonNullable<KeyFigure["level"]> }) {
  return (
    <span className={`inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[12px] font-medium leading-none ${RISK_FILL[level]}`}>
      {RISK_WORD[level]}
      <span className="sr-only"> risk</span>
    </span>
  );
}

export function AtAGlance({ field }: { field: LoadedField }) {
  const figures = keyFigures(field, 4);
  if (figures.length === 0) return null;

  return (
    <section aria-labelledby={HEADING_ID}>
      <h2 id={HEADING_ID} className="eyebrow">
        At a glance
      </h2>
      <ul className={`mt-3 grid divide-x divide-line overflow-hidden rounded-card border border-line bg-paper shadow-card ${COLUMNS[figures.length]}`}>
        {figures.map((f) => (
          <li key={f.id} className="grid min-w-0">
            <a
              href={`#finding-${f.id}`}
              className="flex min-w-0 flex-col gap-3 p-6 text-loam no-underline transition-colors duration-150 hover:bg-teal-soft/50 focus-visible:-outline-offset-2"
            >
              <span className="flex min-h-6 items-center justify-between gap-3">
                <span className="truncate text-[14px] font-medium text-loam-2">{f.label}</span>
                {f.level ? <RiskChip level={f.level} /> : null}
              </span>
              <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="figure text-[44px] font-medium leading-none tracking-[-0.04em] text-loam">{f.value}</span>
                <span className="text-small text-loam-2">{f.unit}</span>
              </span>
              {f.detail ? <span className="line-clamp-2 text-caption text-muted">{f.detail}</span> : null}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
