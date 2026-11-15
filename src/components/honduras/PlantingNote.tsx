// "Best day to plant" on /honduras: the least risky day in the frozen 14-day window (dated, never
// "the next 14 days"), the window as a strip of days each carrying a risk word, and the soil water
// bucket in millimetres (formatRain, metric). Everything comes from the planting block of
// data/fields/choluteca.json. That block lists no dataset for its numbers, so the card says so
// instead of inventing a source (and shows `planting.sources` if the file ever has them).
// Server component. Missing or broken pieces show "Not enough data".

import { SectionHeading } from "@/components/honduras/SectionHeading";
import { CARD_CLASS } from "@/components/shared/Card";
import { cropLabel } from "@/components/shared/crops";
import { formatDay, RISK_WORD } from "@/components/shared/format";
import { NotEnoughData } from "@/components/shared/NotEnoughData";
import { RISK_FILL, RiskLevel } from "@/components/shared/RiskLevel";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { formatRain } from "@/components/shared/units";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import type { LoadedField } from "@/lib/content";
import type { Glossary, Planting, PlantingDay, RiskLevel as Level, Source } from "@/lib/types";

const LEVELS: readonly Level[] = ["low", "medium", "high"];

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const pct = (n: number) => Math.min(100, Math.max(0, n));
/** Whole millimetres with the unit: "44 mm". The planting numbers are coarse, so no decimals. */
const mm = (value: number) => formatRain(value, "metric", 0);

type Bucket = { currentPct: number; plantLinePct: number; forecastMm: number; capacityMm: number };

type ReadPlanting = {
  crop: string;
  days: PlantingDay[];
  best: PlantingDay;
  bucket: Bucket | null;
  modelNote: string | null;
  sources: Source[];
};

/** The planting block, checked: null when there is no usable best day. */
function readPlanting(planting: Planting | undefined | null): ReadPlanting | null {
  if (!planting || typeof planting.crop !== "string" || !Array.isArray(planting.days)) return null;
  const days = planting.days.filter((d): d is PlantingDay => !!d && typeof d.date === "string" && finite(d.risk) && LEVELS.includes(d.level));
  const best = days.find((d) => d.date === planting.bestDate);
  if (!best) return null;

  const b = planting.bucket;
  const bucket =
    b && finite(b.currentPct) && finite(b.plantLinePct) && finite(b.forecastMm) && finite(b.capacityMm) && b.capacityMm > 0
      ? { currentPct: pct(b.currentPct), plantLinePct: pct(b.plantLinePct), forecastMm: Math.max(0, b.forecastMm), capacityMm: b.capacityMm }
      : null;

  // The type has no `sources` on a planting block; the file may carry them one day.
  const extra = (planting as { sources?: unknown }).sources;
  const sources = Array.isArray(extra)
    ? extra.filter((s): s is Source => !!s && typeof (s as Source).dataset === "string" && typeof (s as Source).url === "string")
    : [];

  return {
    crop: planting.crop,
    days,
    best,
    bucket,
    modelNote: typeof planting.modelNote === "string" && planting.modelNote.trim() ? planting.modelNote.trim() : null,
    sources,
  };
}

/** "Sun, Nov 15 to Sat, Nov 28, 2026". The year is added to the first day too if the window crosses a new year. */
function windowWords(first: string, last: string): string {
  const year = (iso: string) => iso.slice(0, 4);
  const start = year(first) === year(last) ? formatDay(first) : `${formatDay(first)}, ${year(first)}`;
  return `${start} to ${formatDay(last)}, ${year(last)}`;
}

function DayStrip({ days, bestDate }: { days: PlantingDay[]; bestDate: string }) {
  return (
    <div>
      {/* Two rows of seven: a day tile is wide enough to spell its risk word ("Medium") at 12 px. */}
      <ol aria-label="Each day in the window and its risk" className="m-0 grid list-none grid-cols-4 gap-x-1.5 gap-y-3 p-0 sm:grid-cols-7">
        {days.map((day) => {
          const isBest = day.date === bestDate;
          return (
            <li
              key={day.date}
              title={`${formatDay(day.date)}: ${RISK_WORD[day.level]} risk, ${Math.round(day.risk * 100)}%${isBest ? " (best day)" : ""}`}
              aria-label={`${formatDay(day.date)}: ${RISK_WORD[day.level]} risk, ${Math.round(day.risk * 100)} percent${isBest ? ", the best day" : ""}`}
              className="min-w-0 text-center"
            >
              <span aria-hidden="true" className="figure block text-caption text-muted">
                {Number(day.date.slice(8, 10))}
              </span>
              <span
                aria-hidden="true"
                className={`mt-1 flex h-11 items-center justify-center rounded-md px-1 text-[12px] font-medium leading-none tracking-tight ${RISK_FILL[day.level]} ${
                  isBest ? "outline outline-2 outline-offset-2 outline-loam" : ""
                }`}
              >
                {RISK_WORD[day.level]}
              </span>
              <span aria-hidden="true" className="mt-1.5 block h-4 text-caption font-medium leading-none text-loam">
                {isBest ? "Best" : ""}
              </span>
            </li>
          );
        })}
      </ol>
      <ul aria-label="Color key" className="m-0 mt-4 flex list-none flex-wrap items-center gap-2 p-0">
        {LEVELS.map((level) => (
          <li key={level}>
            <RiskLevel level={level} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The bucket gauge and its words. All figures in mm; the percentages are the file's. */
function SoilBucket({ bucket, crop }: { bucket: Bucket; crop: string }) {
  const { currentPct, plantLinePct, forecastMm, capacityMm } = bucket;
  const currentMm = (capacityMm * currentPct) / 100;
  const lineMm = (capacityMm * plantLinePct) / 100;
  const rainPct = Math.min(100 - currentPct, (forecastMm / capacityMm) * 100);
  const afterMm = currentMm + forecastMm;
  const afterPct = Math.round((afterMm / capacityMm) * 100);

  const verdict =
    currentMm >= lineMm
      ? `The root zone already holds enough water to plant ${crop}.`
      : `The root zone is about ${mm(lineMm - currentMm)} short of the plant line. If all ${mm(forecastMm)} of forecast rain soaked in, it would reach about ${mm(afterMm)} (${afterPct}%), ${
          afterMm >= lineMm ? "above" : "still below"
        } the line. The planting model counts only part of the rain as soaking in, so treat that as the best case.`;

  return (
    <div>
      <p className="eyebrow">Soil water bucket</p>
      <p className="mt-2 text-h4 text-loam">
        {mm(currentMm)} of {mm(capacityMm)} in the root zone
      </p>

      <div className="relative mt-9">
        <span
          aria-hidden="true"
          className="absolute -top-6 -translate-x-1/2 whitespace-nowrap text-caption font-medium text-loam"
          style={{ left: `${plantLinePct}%` }}
        >
          Plant line
        </span>
        <div
          role="img"
          aria-label={`Root-zone water: ${mm(currentMm)} of ${mm(capacityMm)} now, ${Math.round(currentPct)} percent. Plant line at ${mm(lineMm)}. Forecast rain ${mm(forecastMm)}.`}
          className="relative h-8 overflow-hidden rounded-control bg-teal-soft"
        >
          <span className="absolute inset-y-0 left-0 bg-teal" style={{ width: `${currentPct}%` }} />
          <span
            className="absolute inset-y-0"
            style={{
              left: `${currentPct}%`,
              width: `${rainPct}%`,
              backgroundImage: "repeating-linear-gradient(135deg, var(--color-sky) 0 4px, var(--color-teal-soft) 4px 8px)",
            }}
          />
        </div>
        <span
          aria-hidden="true"
          className="absolute -bottom-1.5 -top-1.5 w-0 border-l-2 border-dashed border-loam"
          style={{ left: `${plantLinePct}%` }}
        />
        <div aria-hidden="true" className="figure mt-1.5 flex justify-between text-caption text-muted">
          <span>0 mm</span>
          <span>{mm(capacityMm)}</span>
        </div>
      </div>

      <dl className="m-0 mt-5 grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-5 gap-y-2 text-small">
        <dt className="flex items-center gap-2 text-loam-2">
          <span aria-hidden="true" className="size-3 rounded-[3px] bg-teal" />
          Water in the root zone now
        </dt>
        <dd className="figure m-0 text-right text-loam">
          {mm(currentMm)} ({Math.round(currentPct)}% of {mm(capacityMm)})
        </dd>
        <dt className="flex items-center gap-2 text-loam-2">
          <span aria-hidden="true" className="h-3 w-0 border-l-2 border-dashed border-loam" />
          Plant line
        </dt>
        <dd className="figure m-0 text-right text-loam">
          {mm(lineMm)} ({Math.round(plantLinePct)}%)
        </dd>
        <dt className="flex items-center gap-2 text-loam-2">
          <span
            aria-hidden="true"
            className="size-3 rounded-[3px]"
            style={{ backgroundImage: "repeating-linear-gradient(135deg, var(--color-sky) 0 2px, var(--color-teal-soft) 2px 4px)" }}
          />
          Forecast rain
        </dt>
        <dd className="figure m-0 text-right text-loam">{mm(forecastMm)}</dd>
      </dl>

      <p className="mt-4 rounded-control border-l-2 border-teal bg-teal-soft px-4 py-3 text-small text-loam">{verdict}</p>
    </div>
  );
}

export function PlantingNote({ field, glossary }: { field: LoadedField; glossary: Glossary }) {
  const read = readPlanting(field.planting);

  const heading = (
    <SectionHeading
      id="planting-title"
      eyebrow="When to plant"
      title={read ? `Best day to plant ${cropLabel(read.crop).toLowerCase()}` : "Best day to plant"}
      lede={
        read
          ? `Of the ${read.days.length} days we saved, ${windowWords(read.days[0].date, read.days[read.days.length - 1].date)}, this is the one with the lowest chance of a damaging dry spell.`
          : undefined
      }
    />
  );

  if (!read) {
    return (
      <section aria-labelledby="planting-title" className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8 pt-16 md:pt-24">
        {heading}
        <div className="mt-8">
          <NotEnoughData field={field} part="planting" />
        </div>
      </section>
    );
  }

  const { best, days, bucket, modelNote, sources, crop } = read;
  const highDays = days.filter((d) => d.level === "high").length;

  return (
    <section aria-labelledby="planting-title" className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8 pt-16 md:pt-24">
      {heading}

      <div className={`${CARD_CLASS} mt-8 p-5 sm:p-8`}>
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-14">
          <div className="min-w-0">
            <p className="eyebrow">Least risky day</p>
            <p className="mt-2 text-h1 text-loam">
              {formatDay(best.date)}
              <span className="figure ml-3 text-h4 font-normal text-muted">{best.date.slice(0, 4)}</span>
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <RiskLevel level={best.level} />
              <span className="text-body text-loam-2">
                <span className="figure text-loam">{Math.round(best.risk * 100)}%</span> chance of a damaging dry spell if you
                plant {cropLabel(crop).toLowerCase()} that day
              </span>
            </div>

            <div className="mt-8">
              <DayStrip days={days} bestDate={best.date} />
            </div>

            <p className="mt-6 text-body text-loam-2">
              <span className="figure text-loam">
                {highDays} of {days.length} days
              </span>{" "}
              in this window are high risk.
            </p>
            {modelNote ? <p className="mt-3 max-w-[34em] text-small text-loam-2">{modelNote}</p> : null}
            <WhatDoesThisMean glossary={glossary} glossaryKey="dry-spell" className="mt-5" />
          </div>

          <div className="min-w-0 border-l border-line pl-14">
            {bucket ? (
              <SoilBucket bucket={bucket} crop={cropLabel(crop).toLowerCase()} />
            ) : (
              <NotEnoughData field={field} part="planting" title="No soil water numbers">
                The planting data for this plot has no usable soil water figures.
              </NotEnoughData>
            )}
            <WhatDoesThisMean glossary={glossary} glossaryKey="root-zone" className="mt-5" />
          </div>
        </div>

        <SourceCaption
          sources={sources}
          note={
            sources.length > 0
              ? "Risk levels: Exo Crop planting model, saved with the data for this plot."
              : "Risk levels and soil water: Exo Crop planting model, saved with the data for this plot. No dataset is recorded for these numbers, so treat them as a rough guide. Advice only: check with your local extension technician."
          }
          className="mt-8 border-t border-line pt-4"
        />
      </div>
    </section>
  );
}
