// "Best day to plant" on /honduras: the least risky day in the frozen 14-day window (dated, never
// "the next 14 days"), the window as a strip of days each carrying a risk word, and the soil water
// bucket in millimetres (formatRain, metric). Everything comes from the planting block of
// data/fields/choluteca.json. That block lists no dataset for its numbers, so the card says so
// instead of inventing a source (and shows `planting.sources` if the file ever has them).
// Server component. Missing or broken pieces show "Not enough data".

import { rich } from "@/components/data-page/rich";
import { SectionHeading } from "@/components/honduras/SectionHeading";
import { CARD_CLASS } from "@/components/shared/Card";
import { cropLabel } from "@/components/shared/crops";
import { formatDay, riskPhrase, riskWord } from "@/components/shared/format";
import { NotEnoughData } from "@/components/shared/NotEnoughData";
import { RISK_FILL, RiskLevel } from "@/components/shared/RiskLevel";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { formatRain } from "@/components/shared/units";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import type { LoadedField } from "@/lib/content";
import type { Locale } from "@/lib/i18n/locales";
import { getLocale, getT } from "@/lib/i18n/server";
import type { TFunction } from "@/lib/i18n/translate";
import type { Glossary, Planting, PlantingDay, RiskLevel as Level, Source } from "@/lib/types";

const LEVELS: readonly Level[] = ["low", "medium", "high"];

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const pct = (n: number) => Math.min(100, Math.max(0, n));
/** Whole millimetres with the unit: "44 mm". The planting numbers are coarse, so no decimals. */
const mm = (value: number, locale: Locale) => formatRain(value, "metric", 0, locale);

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
function windowWords(first: string, last: string, locale: Locale, t: TFunction): string {
  const year = (iso: string) => iso.slice(0, 4);
  const start = year(first) === year(last) ? formatDay(first, locale) : `${formatDay(first, locale)}, ${year(first)}`;
  return t("honduras.note.window", { start, end: formatDay(last, locale), year: year(last) });
}

async function DayStrip({ days, bestDate }: { days: PlantingDay[]; bestDate: string }) {
  const locale = await getLocale();
  const t = await getT();
  return (
    <div>
      {/* Two rows of seven: a day tile is wide enough to spell its risk word ("Medium") at 12 px. */}
      <ol aria-label={t("honduras.day.list")} className="m-0 grid list-none grid-cols-4 gap-x-1.5 gap-y-3 p-0 sm:grid-cols-7">
        {days.map((day) => {
          const isBest = day.date === bestDate;
          return (
            <li
              key={day.date}
              title={`${t("honduras.day.title", {
                day: formatDay(day.date, locale),
                risk: riskPhrase(day.level, locale),
                pct: Math.round(day.risk * 100),
              })}${isBest ? t("honduras.day.best") : ""}`}
              aria-label={`${t("honduras.day.aria", {
                day: formatDay(day.date, locale),
                risk: riskPhrase(day.level, locale),
                pct: Math.round(day.risk * 100),
              })}${isBest ? t("honduras.day.bestAria") : ""}`}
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
                {riskWord(day.level, locale)}
              </span>
              <span aria-hidden="true" className="mt-1.5 block h-4 text-caption font-medium leading-none text-loam">
                {isBest ? t("honduras.day.bestTag") : ""}
              </span>
            </li>
          );
        })}
      </ol>
      <ul aria-label={t("honduras.day.colorKey")} className="m-0 mt-4 flex list-none flex-wrap items-center gap-2 p-0">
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
async function SoilBucket({ bucket, crop }: { bucket: Bucket; crop: string }) {
  const locale = await getLocale();
  const t = await getT();
  const { currentPct, plantLinePct, forecastMm, capacityMm } = bucket;
  const currentMm = (capacityMm * currentPct) / 100;
  const lineMm = (capacityMm * plantLinePct) / 100;
  const rainPct = Math.min(100 - currentPct, (forecastMm / capacityMm) * 100);
  const afterMm = currentMm + forecastMm;
  const afterPct = Math.round((afterMm / capacityMm) * 100);

  const verdict =
    currentMm >= lineMm
      ? t("honduras.bucket.enough", { crop })
      : t("honduras.bucket.short", {
          gap: mm(lineMm - currentMm, locale),
          forecast: mm(forecastMm, locale),
          after: mm(afterMm, locale),
          pct: afterPct,
          rel: afterMm >= lineMm ? t("honduras.bucket.above") : t("honduras.bucket.below"),
        });

  return (
    <div>
      <p className="eyebrow">{t("honduras.bucket.eyebrow")}</p>
      <p className="mt-2 text-h4 text-loam">
        {t("honduras.bucket.now", { current: mm(currentMm, locale), capacity: mm(capacityMm, locale) })}
      </p>

      <div className="relative mt-9">
        <span
          aria-hidden="true"
          className="absolute -top-6 -translate-x-1/2 whitespace-nowrap text-caption font-medium text-loam"
          style={{ left: `${plantLinePct}%` }}
        >
          {t("honduras.bucket.plantLine")}
        </span>
        <div
          role="img"
          aria-label={t("honduras.bucket.aria", {
            current: mm(currentMm, locale),
            capacity: mm(capacityMm, locale),
            pct: Math.round(currentPct),
            line: mm(lineMm, locale),
            forecast: mm(forecastMm, locale),
          })}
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
          <span>{mm(capacityMm, locale)}</span>
        </div>
      </div>

      <dl className="m-0 mt-5 grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-5 gap-y-2 text-small">
        <dt className="flex items-center gap-2 text-loam-2">
          <span aria-hidden="true" className="size-3 rounded-[3px] bg-teal" />
          {t("honduras.bucket.waterNow")}
        </dt>
        <dd className="figure m-0 text-right text-loam">
          {t("honduras.bucket.nowValue", {
            current: mm(currentMm, locale),
            pct: Math.round(currentPct),
            capacity: mm(capacityMm, locale),
          })}
        </dd>
        <dt className="flex items-center gap-2 text-loam-2">
          <span aria-hidden="true" className="h-3 w-0 border-l-2 border-dashed border-loam" />
          {t("honduras.bucket.plantLine")}
        </dt>
        <dd className="figure m-0 text-right text-loam">
          {t("honduras.bucket.lineValue", { line: mm(lineMm, locale), pct: Math.round(plantLinePct) })}
        </dd>
        <dt className="flex items-center gap-2 text-loam-2">
          <span
            aria-hidden="true"
            className="size-3 rounded-[3px]"
            style={{ backgroundImage: "repeating-linear-gradient(135deg, var(--color-sky) 0 2px, var(--color-teal-soft) 2px 4px)" }}
          />
          {t("honduras.bucket.forecast")}
        </dt>
        <dd className="figure m-0 text-right text-loam">{mm(forecastMm, locale)}</dd>
      </dl>

      <p className="mt-4 rounded-control border-l-2 border-teal bg-teal-soft px-4 py-3 text-small text-loam">{verdict}</p>
    </div>
  );
}

export async function PlantingNote({ field, glossary }: { field: LoadedField; glossary: Glossary }) {
  const locale = await getLocale();
  const t = await getT();
  const read = readPlanting(field.planting);

  const heading = (
    <SectionHeading
      id="planting-title"
      eyebrow={t("honduras.note.eyebrow")}
      title={
        read
          ? t("honduras.note.titleCrop", { crop: cropLabel(read.crop, locale).toLowerCase() })
          : t("honduras.note.title")
      }
      lede={
        read
          ? t("honduras.note.lede", {
              count: read.days.length,
              window: windowWords(read.days[0].date, read.days[read.days.length - 1].date, locale, t),
            })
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
  const cropWord = cropLabel(crop, locale).toLowerCase();

  return (
    <section aria-labelledby="planting-title" className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8 pt-16 md:pt-24">
      {heading}

      <div className={`${CARD_CLASS} mt-8 p-5 sm:p-8`}>
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-14">
          <div className="min-w-0">
            <p className="eyebrow">{t("honduras.note.least")}</p>
            <p className="mt-2 text-h1 text-loam">
              {formatDay(best.date, locale)}
              <span className="figure ml-3 text-h4 font-normal text-muted">{best.date.slice(0, 4)}</span>
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <RiskLevel level={best.level} />
              <span className="text-body text-loam-2">
                {rich(t("honduras.note.chance", { crop: cropWord }), {
                  pct: <span className="figure text-loam">{Math.round(best.risk * 100)}%</span>,
                })}
              </span>
            </div>

            <div className="mt-8">
              <DayStrip days={days} bestDate={best.date} />
            </div>

            <p className="mt-6 text-body text-loam-2">
              {rich(t("honduras.note.highDays"), {
                figure: (
                  <span className="figure text-loam">
                    {t("honduras.note.ofDays", { high: highDays, total: days.length })}
                  </span>
                ),
              })}
            </p>
            {modelNote ? <p className="mt-3 max-w-[34em] text-small text-loam-2">{modelNote}</p> : null}
            <WhatDoesThisMean glossary={glossary} glossaryKey="dry-spell" className="mt-5" />
          </div>

          {/* Beside the strip from `lg`: a hairline and 56 px of room. Stacked below it, so the gauge keeps the full width of the card. */}
          <div className="min-w-0 border-t border-line pt-8 lg:border-l lg:border-t-0 lg:pl-14 lg:pt-0">
            {bucket ? (
              <SoilBucket bucket={bucket} crop={cropWord} />
            ) : (
              <NotEnoughData field={field} part="planting" title={t("honduras.note.noBucket.title")}>
                {t("honduras.note.noBucket")}
              </NotEnoughData>
            )}
            <WhatDoesThisMean glossary={glossary} glossaryKey="root-zone" className="mt-5" />
          </div>
        </div>

        <SourceCaption
          sources={sources}
          note={sources.length > 0 ? t("honduras.note.src.model") : t("honduras.note.src.noSource")}
          className="mt-8 border-t border-line pt-4"
        />
      </div>
    </section>
  );
}
