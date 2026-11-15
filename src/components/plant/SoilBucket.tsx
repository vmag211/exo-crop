// Soil water bucket (When to plant, docs/fable-build-prompt.md section 5.6).
// A card: a plain verdict, then the gauge it comes from (bucket/BucketGauge.tsx, drawn to scale)
// with where the forecast rain comes from and what the striped part assumes, then the root-zone
// explanation. `framed` (the default) draws the white card itself; `framed={false}` is for use
// inside another card, such as the side column of the plant view.
// Every figure is taken from the planting bucket (percentages, and depths in mm shown in the field's
// own units: inches for US fields, mm for the rest) or from the forecast rain passed in; the sums
// are in bucket/model.ts. Nothing is estimated here.
// Server-safe: no hooks, no dates read from the clock.

import type { ReactNode } from "react";

import { BucketGauge } from "@/components/plant/bucket/BucketGauge";
import {
  buildBucketModel,
  depthSteps,
  formatDepth,
  formatSteps,
  type BucketModel,
  type BucketVerdict,
} from "@/components/plant/bucket/model";
import type { PlantingBucket } from "@/components/plant/planting";
import { CARD_CLASS } from "@/components/shared/Card";
import type { UnitSystem } from "@/components/shared/fieldMeta";
import { formatDay, parseDay } from "@/components/shared/format";
import { Icon, type IconName } from "@/components/shared/Icon";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { EmptyState } from "@/components/shared/States";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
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
const VERDICTS: Record<BucketVerdict, { title: string; icon: IconName; tint: string; iconClass: string }> = {
  ready: { title: "Ready to plant", icon: "check", tint: "bg-teal-soft", iconClass: "text-teal" },
  wait: { title: "Wait for the rain", icon: "droplet", tint: "bg-sky/15", iconClass: "text-loam-2" },
  dry: { title: "Too dry for now", icon: "alert", tint: "bg-clay/10", iconClass: "text-clay" },
};

/** "2026-11-19" -> "Thu, Nov 19"; null when the date is missing or malformed. */
function dayInWords(iso: unknown): string | null {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  return Number.isNaN(parseDay(iso).getTime()) ? null : formatDay(iso);
}

/** A figure with its unit inside a sentence: mono, tabular, never split across lines. */
function Fig({ children }: { children: ReactNode }) {
  return <span className="figure text-[0.94em] sm:whitespace-nowrap">{children}</span>;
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
  const u = model.units;
  const cropName = typeof crop === "string" ? crop.trim() : "";
  const enough = cropName ? `enough to plant ${cropName}` : "enough to plant";
  const now = <Fig>{formatDepth(model.currentMm, u)}</Fig>;
  const line = <Fig>{formatDepth(model.plantLineMm, u)}</Fig>;
  const rain = model.rainMm !== null && model.rainMm > 0 ? <Fig>{formatDepth(model.rainMm, u)}</Fig> : null;
  // A trace too small to print as a depth reads as "a trace of rain", not "the under 0.01 in of rain".
  const trace = model.rainMm !== null && model.rainMm > 0 && formatDepth(model.rainMm, u).startsWith("under");
  const rainOf = trace ? "trace of rain" : <>{rain} of rain</>;
  // The forecast rain is a sum over the calendar days, so say which days. The total saved with the
  // field data has no recorded period, so then it is only "the forecast".
  const when =
    model.rainFromForecast && range ? (
      <>
        {" "}
        for <span className="whitespace-nowrap">{range.first} to {range.last}</span>
      </>
    ) : null;
  // Gaps are worked out in printed steps (0.1 in, or 1 mm) from the figures as printed, so they add up.
  const nowSteps = depthSteps(model.currentMm, u);
  const lineSteps = depthSteps(model.plantLineMm, u);
  const rainSteps = depthSteps(model.rainMm ?? 0, u);

  if (model.verdict === "ready") {
    return (
      <>
        The root zone holds {now} of water. That {nowSteps > lineSteps ? "is more than" : "meets"} the {line} that
        is {enough}.{rain ? <> The forecast{when} would add {rain}.</> : null}
      </>
    );
  }

  if (model.verdict === "wait") {
    return (
      <>
        The root zone holds {now} of water, <Fig>{formatSteps(lineSteps - nowSteps, u)}</Fig> short of the {line} that
        is {enough}. The {rainOf} in the forecast{when} would be enough to reach it.
        {day ? (
          <>
            {" "}
            The best day on the calendar is <Fig>{day}</Fig>.
          </>
        ) : null}
      </>
    );
  }

  if (rain) {
    return (
      <>
        The root zone holds {now} of water. Even with the {rainOf} in the forecast{when}, it would be{" "}
        <Fig>{formatSteps(lineSteps - nowSteps - rainSteps, u)}</Fig> short of the {line} that is {enough}.
      </>
    );
  }
  return (
    <>
      The root zone holds {now} of water, <Fig>{formatSteps(lineSteps - nowSteps, u)}</Fig> short of the {line} that
      is {enough}, and {model.rainMm === null ? "there is no forecast rain figure to add" : "no rain is in the forecast"}.
    </>
  );
}

/** Where the forecast rain comes from, which days it adds up, and what the striped part assumes. */
function forecastNote(model: BucketModel, range?: ForecastWindow): string {
  if (model.rainMm === null) {
    return "No forecast rain figure is available, so only the water in the soil now is drawn.";
  }
  const source = model.live ? "Live forecast from Open-Meteo." : model.rainFromForecast ? "Saved forecast." : null;
  const period = model.rainFromForecast
    ? range
      ? `Rain summed over the ${range.days} days on the calendar.`
      : null
    : "Saved total; the period it covers is not recorded.";
  const assumption =
    model.rainMm === 0
      ? "That total is zero, so there is no striped part."
      : model.overflows
        ? "That is more rain than the root zone has room for, so the striped part stops at the rim."
        : "The striped part assumes all of it soaks into the root zone.";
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
  const result = buildBucketModel(bucket, units, forecastMm, forecastSource);
  const Heading = `h${headingLevel}` as const;
  // Framed: a white card of its own. Unframed: one column that fills the card it sits in.
  const frame = framed ? `w-full ${CARD_CLASS} p-5 ${className}` : `w-full min-w-0 ${className}`;

  const header = (
    <header>
      <p className="eyebrow">Soil water</p>
      <Heading className="mt-1.5 text-h4">Soil water bucket</Heading>
      <p className="mt-1 text-small text-loam-2">
        How much water your field{"'"}s root zone holds now, and what the forecast rain would add.
      </p>
    </header>
  );

  if (!result.ok) {
    return (
      <section aria-label="Soil water bucket" className={frame}>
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
  const note = [sourceNote, forecastNote(model, forecastWindow)].filter(Boolean).join(" ");
  const captionNote = hasSources ? note : `We don’t have a source for these soil water numbers. ${note}`;

  return (
    <section aria-label="Soil water bucket" className={frame}>
      {header}

      <div aria-live="polite" className={`mt-4 rounded-control px-4 py-3.5 ${verdict.tint}`}>
        <p className="flex items-center gap-2 font-display text-h4 text-loam">
          <Icon name={verdict.icon} size={24} className={verdict.iconClass} />
          {verdict.title}
        </p>
        <p className="mt-1.5 text-[15px] leading-normal text-loam">
          <VerdictText model={model} crop={crop} day={dayInWords(bestDate)} range={forecastWindow} />
        </p>
      </div>

      <figure aria-label="Root-zone water gauge, drawn to scale" className="m-0 mt-5">
        <BucketGauge model={model} />
      </figure>

      <SourceCaption sources={sources ?? []} note={captionNote} className="mt-3" />
      <WhatDoesThisMean glossary={glossary} glossaryKey="root-zone" className="mt-3" />
    </section>
  );
}
