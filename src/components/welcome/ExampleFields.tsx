// "Or try an example field": one card per demo field (county, rotation in words, acres, the crops
// grown each year). Plain server-rendered links to the workspace: no client JavaScript and no data
// fetch of their own, so they work even when search is down or the network is off.

import Link from "next/link";

import { CARD_CLASS } from "@/components/shared/Card";
import { CropLegend } from "@/components/shared/CropSwatch";
import { Icon } from "@/components/shared/Icon";
import { CROP_STYLES, historyParts, type CropKind } from "@/components/shared/crops";
import { formatAcres } from "@/components/shared/format";
import { fieldHref } from "@/components/shared/nav";
import { RotationName } from "@/components/welcome/RotationName";
import type { LoadedField } from "@/lib/content";
import type { FieldSummary } from "@/lib/types";

export type ExampleField = { summary: FieldSummary; field: LoadedField | null };

/** "Soybean → Corn → Wheat / double-crop soybean" -> "Soybean, then corn, then wheat, then double-crop soybean". */
export function rotationInWords(label: string): string {
  const steps = label
    .split(/\s*(?:→|\/)\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (steps.length === 0) return "";
  const lowered = steps.map((s, i) => (i === 0 ? s[0].toUpperCase() + s.slice(1) : s.toLowerCase()));
  return lowered.length === 1 ? `${lowered[0]} every year` : lowered.join(", then ");
}

/** The crop history of a field file, tolerant of partial pipeline output: only well-formed rows. */
function historyOf(field: LoadedField | null): { year: number; crop: string }[] {
  const history = field?.cropHistory;
  if (!Array.isArray(history)) return [];
  return history.filter((h) => h && typeof h.year === "number" && typeof h.crop === "string");
}

/** The crop kinds that appear in any example field's history (for the shared legend). */
export function historyKinds(examples: readonly ExampleField[]): CropKind[] {
  const kinds = new Set<CropKind>();
  for (const { field } of examples) {
    for (const h of historyOf(field)) {
      for (const p of historyParts(h.crop)) if (p.kind) kinds.add(p.kind);
    }
  }
  return [...kinds];
}

function HistoryStrip({ history }: { history: readonly { year: number; crop: string }[] }) {
  const years = [...history].sort((a, b) => a.year - b.year);
  if (years.length === 0) return null;
  const first = years[0].year;
  const last = years[years.length - 1].year;
  const spoken = years.map((y) => `${y.year} ${historyParts(y.crop).map((p) => p.name).join(" then ")}`).join(", ");
  return (
    <div>
      <div role="img" aria-label={`Crop grown each year, ${first} to ${last}: ${spoken}`} className="flex gap-[3px]">
        {years.map((y) => (
          <div key={y.year} aria-hidden="true" className="flex h-7 min-w-0 flex-1 overflow-hidden rounded-[5px] border border-line">
            {historyParts(y.crop).map((p, i) => (
              <div key={i} className={`min-w-0 flex-1 ${p.kind ? CROP_STYLES[p.kind].fillClass : "bg-paper"}`} />
            ))}
          </div>
        ))}
      </div>
      <p aria-hidden="true" className="figure mt-1.5 flex justify-between text-[13px] text-muted">
        <span>{first}</span>
        <span>{last}</span>
      </p>
    </div>
  );
}

export function ExampleFields({ examples }: { examples: readonly ExampleField[] }) {
  return (
    <ul className="grid grid-cols-3 gap-5">
      {examples.map(({ summary, field }) => {
        const acres = formatAcres(field?.acres);
        const history = historyOf(field);
        const lastYear = history.length > 0 ? [...history].sort((a, b) => b.year - a.year)[0] : null;
        const isSample = field?._meta?.mock === true;
        return (
          <li key={summary.id} className="flex">
            <Link
              href={fieldHref(summary.id, { fromWelcome: true })}
              className={`${CARD_CLASS} group flex w-full flex-col p-6 text-loam no-underline transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-sage hover:shadow-lift focus-visible:rounded-card!`}
            >
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                <h3 className="font-display text-[22px] font-semibold tracking-tight">{summary.county}</h3>
                {isSample ? (
                  <span className="inline-flex items-center gap-1.5 rounded-control bg-sage-soft px-2 py-0.5 text-[14px] font-medium text-loam">
                    <Icon name="info" size={16} />
                    Sample values
                  </span>
                ) : null}
              </div>
              <p className="mt-1.5 min-h-[3rem] text-[16px] leading-snug text-loam-2">
                <RotationName name={rotationInWords(field?.rotation?.label ?? summary.rotationLabel ?? "")} />
              </p>
              <div className="mt-5">
                {history.length > 0 ? (
                  <HistoryStrip history={history} />
                ) : (
                  <p className="rounded-control border border-dashed border-line px-3 py-2 text-base text-muted">
                    Not enough data: no crop history for this field.
                  </p>
                )}
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
                <p className="text-base text-loam-2">
                  {acres ? <span className="figure font-medium text-loam">{acres}</span> : <span className="text-muted">Size not recorded</span>}
                  {lastYear ? (
                    <>
                      <span aria-hidden="true" className="px-2 text-line">
                        |
                      </span>
                      <span className="sr-only">, </span>
                      <span className="figure">{lastYear.year}</span>:{" "}
                      <RotationName name={lastYear.crop.replace("/", ", then ").toLowerCase()} />
                    </>
                  ) : null}
                </p>
                <span className="inline-flex items-center gap-1.5 text-base font-medium text-field-green">
                  Open
                  <span className="sr-only"> the {summary.county} example field</span>
                  <Icon name="arrowRight" className="transition-transform duration-200 group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Shared legend for the strips above (kinds that appear in the three histories). */
export function ExampleLegend({ examples }: { examples: readonly ExampleField[] }) {
  const kinds = historyKinds(examples);
  if (kinds.length === 0) return null;
  return <CropLegend kinds={kinds} />;
}
