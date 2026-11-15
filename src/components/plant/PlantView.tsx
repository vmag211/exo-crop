"use client";

// When to plant (docs/fable-build-prompt.md section 5.6): a hero row with the best day, the crop
// selector, a calendar of seven-by-two day tiles with the selected day read out under it, a side
// column with the soil water bucket and "How sure are we?", and a dark note on how the method works.
//
// Everything renders from field.planting, so it works offline. After mount the view asks
// /api/forecast (through the routes wrapper) and, when it answers, adds each day's rain and
// temperature and hands the summed rain to the soil water bucket. The risk levels are the model's,
// saved in the field data: they never change with the live forecast.
//
// Units follow the field (fieldInfo(field).units): inches and °F for US fields, mm and °C for the
// rest. A live field may lack days, the bucket or a forecast: each gap says "Not enough data" (or
// that the forecast is missing) instead of showing a made-up number.
//
// The data holds a planting forecast for one crop per field (planting.crop). Any other crop gets
// a plain "no forecast yet" state: numbers are never reused across crops.

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useState } from "react";

import { CropSelector } from "@/components/plant/CropSelector";
import { DayCalendar, type WeatherState } from "@/components/plant/DayCalendar";
import { DayDetail } from "@/components/plant/DayDetail";
import { forecastSource, formatFetched, readForecast, type ForecastRead } from "@/components/plant/forecastDays";
import { HowSure } from "@/components/plant/HowSure";
import { MethodNote } from "@/components/plant/MethodNote";
import {
  countsInWords,
  percentLabel,
  plantingAnswer,
  readPlanting,
  riskPercent,
  sameCrop,
  shortDay,
  supportedCrops,
} from "@/components/plant/planting";
import { SoilBucket } from "@/components/plant/SoilBucket";
import { OPEN_METEO_FALLBACK, plantingSources } from "@/components/plant/sources";
import { Button, buttonClass } from "@/components/shared/Button";
import { CARD_CLASS } from "@/components/shared/Card";
import { fetchedOn, fieldInfo, missingSources, notEnoughDataReason } from "@/components/shared/fieldMeta";
import { FieldTag } from "@/components/shared/FieldTag";
import { formatDay, sourceLine } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import { fieldHref } from "@/components/shared/nav";
import { NotEnoughData } from "@/components/shared/NotEnoughData";
import { RiskLevel } from "@/components/shared/RiskLevel";
import { forecast, type Forecast } from "@/components/shared/routes";
import { isBaseline, scenarioFromParam } from "@/components/shared/scenarios";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { EmptyState, LoadingState } from "@/components/shared/States";
import type { LoadedField } from "@/lib/content";
import type { Glossary, Source } from "@/lib/types";

export type PlantViewProps = { field: LoadedField; glossary: Glossary };

/** What we know about the forecast behind the tiles, in the words the grower sees. */
type ForecastStatus =
  | { kind: "loading" }
  | { kind: "none" }
  | { kind: "live" | "snapshot"; source: Source | null; fetched: string | null; read: ForecastRead };

const STATUS_WORD = {
  loading: "Checking for a live forecast",
  live: "Live forecast",
  snapshot: "Saved forecast",
  none: "No forecast",
} as const;

const STATUS_DOT = {
  live: "bg-teal",
  snapshot: "bg-wheat",
  none: "border border-muted bg-paper",
} as const;

function statusSentence(status: ForecastStatus): string {
  if (status.kind === "loading") return "Checking for a live forecast.";
  if (status.kind === "none") {
    return "No live or saved day-by-day forecast was available, so the risk on every day comes from past seasons only.";
  }
  const name = status.source ? sourceLine(status.source) : "the forecast service";
  // When the forecast misses the planting days, the note under the calendar says so (once).
  return status.kind === "live"
    ? `Live forecast from ${name}${status.fetched ? `, fetched ${status.fetched}` : ""}.`
    : `Saved forecast from ${name}${status.fetched ? `, saved ${status.fetched}` : ", with no save time recorded"}. A live forecast was not available.`;
}

const LINK_BUTTON = buttonClass("secondary", "sm");

/** Today as "YYYY-MM-DD" in the grower's time zone. Only ever called after mount. */
function localToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function PlantView({ field, glossary }: PlantViewProps) {
  const info = fieldInfo(field);
  const units = info.units;
  const params = useSearchParams();
  const scenarioParam = params.get("scenario");
  const scenario = scenarioFromParam(scenarioParam);
  const detailId = useId();

  const plan = readPlanting(field.planting);
  const crops = supportedCrops(plan);
  const requestedCrop = params.get("crop");
  // A crop other than the forecast crop was asked for (a link or the address bar): say so plainly.
  const asksOtherCrop = !!requestedCrop && plan.crop !== "" && !sameCrop(requestedCrop, plan.crop);
  // The data may not name the crop at all; the days are still real, so they are shown without a name.
  const cropName = plan.crop || "your crop";

  const [picked, setPicked] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ fieldId: string; result: Forecast | null } | null>(null);
  const [today, setToday] = useState<string | null>(null);

  // Live forecast: asked once per field after mount. It never blocks the page, and a null answer
  // (offline, no snapshot, or a place the service has nothing for) leaves the history-based risk as it is.
  useEffect(() => {
    let cancelled = false;
    forecast(field.id).then((result) => {
      if (!cancelled) setLoaded({ fieldId: field.id, result });
    });
    return () => {
      cancelled = true;
    };
  }, [field.id]);

  // "Now" is read after mount only (never during render), to mark days that have already passed.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setToday(localToday()));
    return () => cancelAnimationFrame(frame);
  }, []);

  function selectCrop(next: string) {
    const href = fieldHref(field.id, {
      view: "plant",
      scenario: scenarioParam,
      crop: sameCrop(next, plan.crop) ? undefined : next,
    });
    // Next keeps useSearchParams in step with the native history API, so no server round trip.
    window.history.replaceState(null, "", href);
  }

  const { days, best } = plan;
  const dates = days.map((d) => d.date);
  const answer = loaded && loaded.fieldId === field.id ? loaded : null;
  const status: ForecastStatus = !answer
    ? { kind: "loading" }
    : !answer.result
      ? { kind: "none" }
      : {
          kind: answer.result.mode === "live" ? "live" : "snapshot",
          source: forecastSource(answer.result),
          fetched: formatFetched(answer.result.fetchedAt),
          read: readForecast(answer.result, dates, units),
        };
  const read = status.kind === "live" || status.kind === "snapshot" ? status.read : null;
  const weatherState: WeatherState = status.kind === "loading" ? "loading" : read && read.covered > 0 ? "ready" : "none";

  const selected = days.find((d) => d.date === picked) ?? best ?? days[0] ?? null;
  const savedAnswer = plantingAnswer(field.savedAnswers, plan.crop);
  // The glossary's own words for a dry spell, quoted under the headline so the percentage has a meaning.
  const dryEntry = glossary["dry-spell"];
  const askHref = (question: string) => fieldHref(field.id, { view: "ask", scenario: scenarioParam, q: question });
  const compareHref = fieldHref(field.id, { view: "compare", scenario: scenarioParam });

  const actions = (
    <div className="flex flex-wrap gap-2">
      <Link href={askHref(savedAnswer?.question ?? `When should I sow ${cropName === "your crop" ? "my crop" : cropName}?`)} className={LINK_BUTTON}>
        <Icon name="chat" />
        Ask about this
      </Link>
      <Link href={compareHref} className={LINK_BUTTON}>
        <Icon name="compare" />
        Compare rotations
      </Link>
    </div>
  );

  // ---- No usable planting days: a live field the services had nothing for, or malformed days.
  if (!selected) {
    return (
      <div className="space-y-8">
        <header>
          <p className="eyebrow">Best days to plant</p>
          <h1 className="mt-3 text-h1">When to plant</h1>
          <FieldTag info={info} className="mt-4" />
        </header>
        <NotEnoughData field={field} part="planting" className="max-w-[44rem]">
          <p>
            {plan.dropped > 0
              ? `The planting days in the data for ${field.name} are not in the shape we expect (a date, a risk from 0 to 1, a level and reasons), so we are not drawing them.`
              : "We do not make up sowing days: they appear here once the planting model has run for this spot."}
          </p>
        </NotEnoughData>
        {actions}
      </div>
    );
  }

  // ---- A crop without a planting forecast: the days are for another crop, so they are not shown.
  if (asksOtherCrop && requestedCrop) {
    return (
      <div className="space-y-8">
        <header>
          <p className="eyebrow">Best days to plant</p>
          <h1 className="mt-3 text-h1">When to sow {requestedCrop}</h1>
          <p className="mt-4 max-w-[46ch] text-lede text-loam-2">
            No sowing dates for {requestedCrop} yet. The field data holds one planting forecast per field, and for{" "}
            {field.name} that crop is {plan.crop}.
          </p>
        </header>
        <CropSelector crops={crops} selected="" onSelect={selectCrop} />
        <EmptyState title={`We only have a planting forecast for ${plan.crop} on this field so far`} className="max-w-[44rem] px-5 py-4">
          <p>
            Best days, risk levels and soil water are worked out for {plan.crop} only. We do not reuse those numbers for{" "}
            {requestedCrop}: the right sowing days differ from crop to crop.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => selectCrop(plan.crop)}>
              <Icon name="calendar" />
              See the {plan.crop} forecast
            </Button>
            <Link href={askHref(`When should I sow ${requestedCrop}?`)} className={LINK_BUTTON}>
              <Icon name="chat" />
              Ask about sowing {requestedCrop}
            </Link>
            <Link href={compareHref} className={LINK_BUTTON}>
              <Icon name="compare" />
              Compare rotations
            </Link>
          </div>
        </EmptyState>
      </div>
    );
  }

  const isSample = info.sample;
  const n = days.length;
  const first = days[0].date;
  const last = days[n - 1].date;
  const passed = today ? days.filter((d) => d.date < today).length : 0;
  const bestPassed = !!today && !!best && best.date < today;
  // Rain summed over the planting days from the forecast, only when it covers every one of them.
  const forecastRainMm = read?.totalMm ?? null;
  const forecastLabel =
    status.kind === "live" || status.kind === "snapshot"
      ? `${STATUS_WORD[status.kind]}${status.source ? `: ${status.source.dataset}` : ""}`
      : null;

  // ---- Sources, as the field data says, minus the services that had nothing for this spot.
  // Rain history (NASA POWER) feeds the risk levels and the water in the soil; the USDA soil survey
  // sizes the bucket, and it covers the United States only.
  const cited = plantingSources(field);
  const powerOk = missingSources(info, "risky-seasons").length === 0;
  const ssurgoOk = missingSources(info, "soil").length === 0 && units === "us";
  const forecastSrc: Source | null =
    status.kind === "live" || status.kind === "snapshot" ? (status.source ?? OPEN_METEO_FALLBACK) : null;
  const sampleNote = isSample ? "Placeholder numbers for this sample field, not measurements: the sources are what the real analysis reads." : "";
  const analysedOn = info.live ? fetchedOn(info) : null;
  const riskSources: Source[] = [...(savedAnswer?.sources ?? []), ...(powerOk ? [cited.power] : []), ...(forecastSrc ? [forecastSrc] : [])];
  const riskNote = [
    info.live
      ? `Risk levels from the Exo Crop planting model, worked out for this spot${analysedOn ? ` on ${analysedOn}` : ""}.`
      : `Risk levels from the Exo Crop planting model, saved with the data for ${field.name}.`,
    powerOk ? "" : notEnoughDataReason(info, "risky-seasons"),
    sampleNote,
  ]
    .filter(Boolean)
    .join(" ");
  const bucketSources: Source[] = [
    ...(ssurgoOk ? [cited.ssurgo] : []),
    ...(powerOk ? [cited.power] : []),
    ...(forecastRainMm !== null && forecastSrc ? [forecastSrc] : []),
  ];
  const bucketNote = [
    ssurgoOk ? "" : notEnoughDataReason(info, "soil"),
    powerOk ? "" : notEnoughDataReason(info, "water-trend"),
    sampleNote,
  ]
    .filter(Boolean)
    .join(" ");

  // The forecast is missing for these days: say so once, next to the tiles, with the reason when a source is listed as down.
  const forecastGone = weatherState === "none";
  const forecastReason = missingSources(info, "forecast").length > 0 ? notEnoughDataReason(info, "forecast") : null;

  return (
    <div className="space-y-8">
      {/* ---- Hero row: the best day, the crop and one sentence why. */}
      <header className="space-y-5">
        {best ? (
          <div>
            <p className="eyebrow">Best days to plant</p>
            <h1 className="mt-3 text-h1">
              <span className="sr-only">Best day to sow {cropName}: </span>
              {formatDay(best.date)}
              <span aria-hidden="true" className="ms-4 align-[0.18em] text-h3 font-medium text-muted">
                sow {cropName}
              </span>
            </h1>
            <p className="mt-4 max-w-[52ch] text-lede text-loam-2">
              Sowing {cropName} that day carries a <span className="figure font-medium text-loam">{percentLabel(riskPercent(best.risk))}</span>{" "}
              chance of a damaging dry spell{plan.bestIsLowest ? `, the lowest of these ${n} days` : ""}.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <RiskLevel level={best.level} />
              <FieldTag info={info} />
            </div>
            <SourceCaption sources={powerOk ? [cited.power] : []} note="Risk from past seasons’ rain." className="mt-3 max-w-[56ch]" />
            {plan.counts.low === 0 ? (
              <p className="mt-3 max-w-[56ch] text-small text-loam-2">
                None of these {n} days is rated low risk, so even the best day carries real risk. It may be worth waiting, or
                talking it over with your extension agent.
              </p>
            ) : null}
            {dryEntry ? (
              <p className="mt-3 max-w-[56ch] text-caption text-muted">
                <span className="font-medium text-loam-2">{dryEntry.term}:</span> {dryEntry.plain}
              </p>
            ) : null}
          </div>
        ) : (
          <div>
            <p className="eyebrow">Best days to plant</p>
            <h1 className="mt-3 text-h1">When to sow {plan.crop || "your crop"}</h1>
            <FieldTag info={info} className="mt-4" />
            <EmptyState className="mt-4 max-w-[44rem]">
              {plan.bestDate
                ? `The field data names ${plan.bestDate} as the best day, but that date is not one of the ${n} days below, so we are not naming a best day.`
                : "The field data does not name a best day, so we are not naming one. The risk for each day is below."}
            </EmptyState>
          </div>
        )}
        <CropSelector crops={crops} selected={plan.crop} onSelect={selectCrop} />
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)_20rem] items-start gap-6 min-[1440px]:grid-cols-[minmax(0,1fr)_21rem]">
        {/* ---- Main column: the calendar and the selected day, then the method note. */}
        <div className="min-w-0 space-y-6">
          <section aria-labelledby={`${detailId}-title`} className={`${CARD_CLASS} p-6`}>
            <div className="flex items-start justify-between gap-6">
              <div className="min-w-0">
                <h2 id={`${detailId}-title`} className="text-h4">
                  Sowing risk{plan.crop ? ` for ${plan.crop}` : ""}, {shortDay(first)} to {shortDay(last)}
                </h2>
                <p className="mt-1 text-small text-loam-2">
                  {countsInWords(plan.counts)}. Pick a day to see why.
                  {weatherState === "ready" && read?.showRain ? " The blue row under each risk is forecast rain." : ""}
                </p>
              </div>

              <div aria-live="polite" className="shrink-0 text-right">
                {status.kind === "loading" ? (
                  <LoadingState label={STATUS_WORD.loading} className="justify-end text-[14px]" />
                ) : (
                  <>
                    <p className="flex items-center justify-end gap-2 text-[14px] font-medium text-loam">
                      <span aria-hidden="true" className={`size-2 rounded-full ${STATUS_DOT[status.kind]}`} />
                      {STATUS_WORD[status.kind]}
                    </p>
                    <p className="mt-0.5 text-caption text-muted">
                      {status.kind === "none"
                        ? "Risk from past seasons only"
                        : `${status.source?.dataset ?? "Forecast"}${
                            status.fetched ? `, ${status.kind === "live" ? "fetched" : "saved"} ${status.fetched}` : ""
                          }`}
                    </p>
                  </>
                )}
              </div>
            </div>

            {passed > 0 ? (
              <p className="mt-4 flex items-start gap-2.5 rounded-control border border-wheat bg-paper px-3.5 py-2.5 text-[14px] text-loam">
                <Icon name="alert" size={16} className="mt-0.5 text-clay" />
                <span>
                  {passed === n ? `All ${n} of these days have passed.` : `${passed} of these ${n} days have already passed.`} This
                  window was saved with your field data and has not been worked out again since
                  {bestPassed && best ? `, and the best day (${formatDay(best.date)}) is behind you` : ""}. Read it as a record,
                  not as advice for today.
                </span>
              </p>
            ) : null}

            <div className="mt-3">
              <DayCalendar
                days={days}
                bestDate={best?.date ?? null}
                selectedDate={selected.date}
                onSelect={setPicked}
                weather={read?.byDate ?? {}}
                weatherState={weatherState}
                showRain={read?.showRain ?? false}
                today={today}
                label={`Sowing risk${plan.crop ? ` for ${plan.crop}` : ""}, day by day. Pick a day to see why.`}
                controls={detailId}
              />
            </div>

            {forecastGone ? (
              <p className="mt-4 flex items-start gap-2 text-caption text-muted">
                <Icon name="cloud" size={16} className="mt-px text-muted" />
                <span>
                  Forecast not available: risk is from past seasons only.
                  {forecastReason ? ` ${forecastReason}` : ""}
                </span>
              </p>
            ) : null}

            <DayDetail
              id={detailId}
              day={selected}
              isBest={selected.date === best?.date}
              isPast={!!today && selected.date < today}
              crop={cropName}
              glossary={glossary}
              weather={read?.byDate[selected.date]}
              weatherState={weatherState}
              forecastLabel={forecastLabel}
              forecastAnswered={read !== null}
            />

            <div className="mt-6 space-y-2 border-t border-line pt-4">
              <div className="max-w-[46em] space-y-1.5 text-small text-loam-2">
                <p>
                  Risk is the chance of a damaging dry spell after planting, worked out from past seasons’ rain records. It does
                  not change with the live forecast, which only fills in each day’s weather. You decide when to sow.
                </p>
                {read !== null && read.covered === 0 ? (
                  <p>The forecast we got does not cover these {n} days, so the tiles show risk from past seasons only.</p>
                ) : null}
                {read !== null && read.covered > 0 && forecastRainMm === null ? (
                  <p>
                    The forecast has rain for {read.rainDays} of these {n} days, so the soil water gauge keeps the rain total
                    saved with your field data.
                  </p>
                ) : null}
                {plan.dropped > 0 ? (
                  <p>
                    {plan.dropped} {plan.dropped === 1 ? "day" : "days"} in the field data could not be read and{" "}
                    {plan.dropped === 1 ? "is" : "are"} left out.
                  </p>
                ) : null}
              </div>
              <SourceCaption sources={riskSources} note={riskNote} />
            </div>
          </section>

          <MethodNote units={units} />
        </div>

        {/* ---- Side column: the soil water bucket and how sure we are. */}
        <aside aria-label="Soil water and confidence" className="min-w-0 space-y-6">
          <div className={`${CARD_CLASS} p-5`}>
            {plan.bucket ? (
              <SoilBucket
                framed={false}
                bucket={plan.bucket}
                units={units}
                crop={plan.crop}
                bestDate={best?.date ?? selected.date}
                forecastMm={forecastRainMm}
                forecastSource={forecastRainMm !== null && status.kind === "live" ? "live" : "saved"}
                forecastWindow={{ first: shortDay(first), last: shortDay(last), days: n }}
                glossary={glossary}
                sources={bucketSources}
                sourceNote={bucketNote}
              />
            ) : (
              <section aria-label="Soil water bucket">
                <p className="eyebrow">Soil water</p>
                <h2 className="mt-1.5 text-h4">Soil water bucket</h2>
                <NotEnoughData field={field} part="planting" className="mt-4">
                  The soil water gauge needs how much water your root zone can hold and how much is in it now. The field data
                  has neither, so the gauge is not drawn.
                </NotEnoughData>
              </section>
            )}
          </div>

          <HowSure
            modelNote={plan.modelNote}
            isSample={isSample}
            day={selected}
            forecastSentence={statusSentence(status)}
            glossary={glossary}
          />
        </aside>
      </div>

      {!isBaseline(scenario) ? (
        <p className="px-1 text-small text-muted">
          The what-if you picked ({scenario.name}) changes the rotation scores in Compare. It does not change this {n}-day
          planting forecast.
        </p>
      ) : null}

      {actions}
    </div>
  );
}
