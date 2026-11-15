// Soil water bucket (When to plant, docs/fable-build-prompt.md section 5.6).
// A card: a plain verdict, then the gauge it comes from (bucket/BucketGauge.tsx, drawn to scale)
// with where the forecast rain comes from and what the striped part assumes, then the root-zone
// explanation. `framed` (the default) draws the white card itself; `framed={false}` is for use
// inside another card, such as the side column of the plant view.
// Every figure is taken from the planting bucket (percentages, and depths in mm shown in the field's
// own units: inches for US fields, mm for the rest) or from the forecast rain passed in; the sums
// are in bucket/model.ts. Nothing is estimated here.
// Rendered only inside the plant view (a client component): it reads the language with hooks.
// No dates are read from the clock.

import { Fragment, type ReactNode } from "react";

import { BucketGauge } from "@/components/plant/bucket/BucketGauge";
import {
  buildBucketModel,
  depthSteps,
  formatDepth,
  formatSteps,
  isTraceDepth,
  type BucketModel,
  type BucketVerdict,
} from "@/components/plant/bucket/model";
import { cropName, type PlantingBucket } from "@/components/plant/planting";
import { CARD_CLASS } from "@/components/shared/Card";
import type { UnitSystem } from "@/components/shared/fieldMeta";
import { formatDay, parseDay } from "@/components/shared/format";
import { Icon, type IconName } from "@/components/shared/Icon";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { EmptyState } from "@/components/shared/States";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import { useLocale, useT } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/locales";
import type { MessageKey, TFunction } from "@/lib/i18n/translate";
import type { Glossary, Source } from "@/lib/types";

/** The days the forecast rain is summed over, as the grower reads them: "Nov 15", "Nov 28", 14. */
export type ForecastWindow = { first: string; last: string; days: number };

/**
 * Soil water bucket: vertical gauge of root-zone water with the "enough to plant" line, the
 * forecast-rain segment and a plain verdict.
 * `forecastMm` overrides bucket.forecastMm when the live forecast is in (null/undefined = saved value).
 * `forecastSource` says which: shown in the caption.
 */
export type SoilBucketProps = {
  bucket: PlantingBucket;
  /** Inches for "us" fields, millimetres for "metric" ones. */
  units: UnitSystem;
  crop: string;
  bestDate: string;
  forecastMm?: number | null;
  forecastSource?: "live" | "saved";
  /** The calendar days that `forecastMm` adds up. Without it the card does not name a period. */
  forecastWindow?: ForecastWindow;
  glossary: Glossary;
  /**
   * Where the soil water level and the bucket size come from: callers should pass the soil
   * moisture source(s). When none are given, the card says the source is not recorded.
   */
  sources?: readonly Source[];
  /** Plain words added to the caption, for example which service had no data. */
  sourceNote?: string;
  /** Heading level of the card title. Default 2. */
  headingLevel?: 2 | 3 | 4;
  /** false drops the card frame and padding, for use inside another card. Default true. */
  framed?: boolean;
  className?: string;
};

// The water colour stays sky and the ink loam: no green on this card, so "ready" is not read as "low risk".
const VERDICTS: Record<BucketVerdict, { title: MessageKey; icon: IconName; tint: string; iconClass: string }> = {
  ready: { title: "plant.verdict.ready", icon: "check", tint: "bg-teal-soft", iconClass: "text-teal" },
  wait: { title: "plant.verdict.wait", icon: "droplet", tint: "bg-sky/15", iconClass: "text-loam-2" },
  dry: { title: "plant.verdict.dry", icon: "alert", tint: "bg-clay/10", iconClass: "text-clay" },
};

/** "2026-11-19" -> "Thu, Nov 19"; null when the date is missing or malformed. */
function dayInWords(iso: unknown, locale: Locale): string | null {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  return Number.isNaN(parseDay(iso).getTime()) ? null : formatDay(iso, locale);
}

/** A figure with its unit inside a sentence: mono, tabular, never split across lines. */
function Fig({ children }: { children: ReactNode }) {
  return <span className="figure text-[0.94em] sm:whitespace-nowrap">{children}</span>;
}

/**
 * A translated sentence with JSX in its {placeholders} ("The root zone holds {now} of water."), so
 * each language keeps its own word order around the figures.
 */
function rich(template: string, parts: Record<string, ReactNode>): ReactNode {
  return template.split(/\{(\w+)\}/).map((piece, i) => <Fragment key={i}>{i % 2 === 1 ? (parts[piece] ?? `{${piece}}`) : piece}</Fragment>);
}

/** The verdict in one or two sentences, using only the bucket numbers and the best day. */
function VerdictText({
  model,
  crop,
  day,
  range,
}: {
  model: BucketModel;
  crop: string;
  day: string | null;
  range?: ForecastWindow;
}) {
  const t = useT();
  const locale = useLocale();
  const u = model.units;
  const cropText = typeof crop === "string" ? crop.trim() : "";
  const enough = cropText ? t("plant.v.enoughCrop", { crop: cropName(locale, cropText) }) : t("plant.v.enough");
  const now = <Fig>{formatDepth(model.currentMm, u, locale)}</Fig>;
  const line = <Fig>{formatDepth(model.plantLineMm, u, locale)}</Fig>;
  const rain = model.rainMm !== null && model.rainMm > 0 ? <Fig>{formatDepth(model.rainMm, u, locale)}</Fig> : null;
  // A trace too small to print as a depth reads as "a trace of rain", not "the under 0.01 in of rain".
  const trace = model.rainMm !== null && model.rainMm > 0 && isTraceDepth(model.rainMm, u);
  const rainOf = trace ? t("plant.v.trace") : rich(t("plant.v.rainOf"), { rain });
  // The forecast rain is a sum over the calendar days, so say which days. The total saved with the
  // field data has no recorded period, so then it is only "the forecast".
  const when =
    model.rainFromForecast && range
      ? rich(t("plant.v.when"), {
          range: <span className="whitespace-nowrap">{t("plant.v.range", { first: range.first, last: range.last })}</span>,
        })
      : null;
  // Gaps are worked out in printed steps (0.1 in, or 1 mm) from the figures as printed, so they add up.
  const nowSteps = depthSteps(model.currentMm, u);
  const lineSteps = depthSteps(model.plantLineMm, u);
  const rainSteps = depthSteps(model.rainMm ?? 0, u);
  const parts = { now, line, enough, when, rainOf };

  if (model.verdict === "ready") {
    return (
      <>
        {rich(t(nowSteps > lineSteps ? "plant.v.readyMore" : "plant.v.readyMeets"), parts)}
        {rain ? rich(t("plant.v.readyRain"), { when, rain }) : null}
      </>
    );
  }

  if (model.verdict === "wait") {
    return (
      <>
        {rich(t("plant.v.wait"), { ...parts, gap: <Fig>{formatSteps(lineSteps - nowSteps, u, locale)}</Fig> })}
        {day ? rich(t("plant.v.waitBest"), { day: <Fig>{day}</Fig> }) : null}
      </>
    );
  }

  if (rain) {
    return <>{rich(t("plant.v.dryRain"), { ...parts, gap: <Fig>{formatSteps(lineSteps - nowSteps - rainSteps, u, locale)}</Fig> })}</>;
  }
  return (
    <>
      {rich(t("plant.v.dry"), {
        ...parts,
        gap: <Fig>{formatSteps(lineSteps - nowSteps, u, locale)}</Fig>,
        tail: model.rainMm === null ? t("plant.v.noFigure") : t("plant.v.noRain"),
      })}
    </>
  );
}

/** Where the forecast rain comes from, which days it adds up, and what the striped part assumes. */
function forecastNote(model: BucketModel, t: TFunction, range?: ForecastWindow): string {
  if (model.rainMm === null) {
    return t("plant.fn.none");
  }
  const source = model.live ? t("plant.fn.live") : model.rainFromForecast ? t("plant.fn.saved") : null;
  const period = model.rainFromForecast
    ? range
      ? t("plant.fn.period", { days: range.days })
      : null
    : t("plant.fn.savedTotal");
  const assumption =
    model.rainMm === 0
      ? t("plant.fn.zero")
      : model.overflows
        ? t("plant.fn.overflow")
        : t("plant.fn.soaks");
  return [source, period, assumption].filter(Boolean).join(" ");
}

export function SoilBucket({
  bucket,
  units,
  crop,
  bestDate,
  forecastMm,
  forecastSource,
  forecastWindow,
  glossary,
  sources,
  sourceNote,
  headingLevel = 2,
  framed = true,
  className = "",
}: SoilBucketProps) {
  const t = useT();
  const locale = useLocale();
  const result = buildBucketModel(bucket, units, forecastMm, forecastSource, locale);
  const Heading = `h${headingLevel}` as const;
  // Framed: a white card of its own. Unframed: one column that fills the card it sits in.
  const frame = framed ? `w-full ${CARD_CLASS} p-5 ${className}` : `w-full min-w-0 ${className}`;

  const header = (
    <header>
      <p className="eyebrow">{t("plant.bucket.eyebrow")}</p>
      <Heading className="mt-1.5 text-h4">{t("plant.bucket.title")}</Heading>
      <p className="mt-1 text-small text-loam-2">
        {t("plant.soil.lede")}
      </p>
    </header>
  );

  if (!result.ok) {
    return (
      <section aria-label={t("plant.bucket.label")} className={frame}>
        {header}
        <EmptyState className="mt-4">{result.reason}</EmptyState>
        <WhatDoesThisMean glossary={glossary} glossaryKey="root-zone" className="mt-4" />
      </section>
    );
  }

  const { model } = result;
  const verdict = VERDICTS[model.verdict];
  // The soil water numbers must never appear without a source or a plain statement that it is missing.
  const hasSources = (sources ?? []).length > 0;
  const note = [sourceNote, forecastNote(model, t, forecastWindow)].filter(Boolean).join(" ");
  const captionNote = hasSources ? note : t("plant.soil.noSource", { note });

  return (
    <section aria-label={t("plant.bucket.label")} className={frame}>
      {header}

      <div aria-live="polite" className={`mt-4 rounded-control px-4 py-3.5 ${verdict.tint}`}>
        <p className="flex items-center gap-2 font-display text-h4 text-loam">
          <Icon name={verdict.icon} size={24} className={verdict.iconClass} />
          {t(verdict.title)}
        </p>
        <p className="mt-1.5 text-[15px] leading-normal text-loam">
          <VerdictText model={model} crop={crop} day={dayInWords(bestDate, locale)} range={forecastWindow} />
        </p>
      </div>

      <figure aria-label={t("plant.soil.gauge")} className="m-0 mt-5">
        <BucketGauge model={model} />
      </figure>

      <SourceCaption sources={sources ?? []} note={captionNote} className="mt-3" />
      <WhatDoesThisMean glossary={glossary} glossaryKey="root-zone" className="mt-3" />
    </section>
  );
}
