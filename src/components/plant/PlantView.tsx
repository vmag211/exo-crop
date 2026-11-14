"use client";

// When to plant (docs/fable-build-prompt.md section 5.6): crop selector, verdict headline,
// best-day calendar with the selected day read out under it, the soil water bucket, and
// "How sure are we?".
//
// Everything renders from field.planting, so it works offline. After mount the view asks
// /api/forecast (through the routes wrapper) and, when it answers, adds each day's rain and
// temperature to the tiles and hands the summed rain to the soil water bucket. The risk levels
// are the model's, saved in the field data: they never change with the live forecast.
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
import {
  countsInWords,
  fieldCrops,
  percentLabel,
  plantingAnswer,
  readPlanting,
  riskPercent,
  sameCrop,
  shortDay,
} from "@/components/plant/planting";
import { SoilBucket } from "@/components/plant/SoilBucket";
import { Button, buttonClass } from "@/components/shared/Button";
import { CARD_CLASS } from "@/components/shared/Card";
import { formatDay, sourceLine } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import { fieldHref } from "@/components/shared/nav";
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
  none: "Saved with the field data",
} as const;

const STATUS_DOT = {
  live: "bg-field-green",
  snapshot: "bg-wheat",
  none: "border border-muted bg-paper",
} as const;

function statusSentence(status: ForecastStatus): string {
  if (status.kind === "loading") return "Checking for a live forecast.";
  if (status.kind === "none") {
    return "Saved with the field data. No live or saved day-by-day forecast was available, so nothing here was refreshed.";
  }
  const name = status.source ? sourceLine(status.source) : "the forecast service";
  const base =
    status.kind === "live"
      ? `Live forecast from ${name}${status.fetched ? `, fetched ${status.fetched}` : ""}.`
      : `Saved forecast from ${name}${status.fetched ? `, saved ${status.fetched}` : ", with no save time recorded"}. A live forecast was not available.`;
  return status.read.covered === 0
    ? `${base} It does not cover these planting days, so the tiles show the saved field data only.`
    : base;
}

// Secondary button look for next/link. The colour and radius are marked important because the
// global `a { color }` and `:focus-visible { border-radius }` rules are unlayered and would
// otherwise win over the text-loam and rounded-control utilities (the corners would snap on focus).
const LINK_BUTTON = buttonClass("secondary", "sm", "text-loam! rounded-control!");

/** Today as "YYYY-MM-DD" in the grower's time zone. Only ever called after mount. */
function localToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function PlantView({ field, glossary }: PlantViewProps) {
  const params = useSearchParams();
  const scenarioParam = params.get("scenario");
  const scenario = scenarioFromParam(scenarioParam);
  const detailId = useId();

  const plan = readPlanting(field.planting);
  const crops = fieldCrops(field.strategies, plan.crop);
  const crop = crops.find((c) => sameCrop(c, params.get("crop"))) ?? (plan.crop || crops[0] || "");
  const showsForecast = plan.crop !== "" && sameCrop(crop, plan.crop);

  const [picked, setPicked] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ fieldId: string; result: Forecast | null } | null>(null);
  const [today, setToday] = useState<string | null>(null);

  // Live forecast: asked once per field after mount. It never blocks the page, and a null answer
  // (offline, or no snapshot) simply leaves the saved planting data as it is.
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
          read: readForecast(answer.result, dates),
        };
  const read = status.kind === "live" || status.kind === "snapshot" ? status.read : null;
  const weatherState: WeatherState = status.kind === "loading" ? "loading" : read && read.covered > 0 ? "ready" : "none";

  const selected = days.find((d) => d.date === picked) ?? best ?? days[0] ?? null;
  const savedAnswer = plantingAnswer(field.savedAnswers, plan.crop);
  const isSample = field._meta?.mock === true;
  // The glossary's own words for a dry spell, quoted under the headline so the percentage has a meaning.
  const dryEntry = glossary["dry-spell"];
  const askHref = (question: string) => fieldHref(field.id, { view: "ask", scenario: scenarioParam, q: question });
  const compareHref = fieldHref(field.id, { view: "compare", scenario: scenarioParam });

  // ---- A crop without a planting forecast (or a field with no planting block at all).
  if (!showsForecast) {
    return (
      <div className="space-y-6">
        <CropSelector crops={crops} selected={crop} forecastCrop={plan.crop} onSelect={selectCrop} />
        <header>
          <h1 className="text-[40px]">{crop ? `When to sow ${crop}` : "When to plant"}</h1>
          <p className="mt-3 max-w-[62ch] text-[17px] text-loam-2">
            {plan.crop
              ? `No sowing dates for ${crop} yet. The field data holds one planting forecast per field, and for ${field.name} that crop is ${plan.crop}.`
              : `The data for ${field.name} has no planting forecast yet.`}
          </p>
        </header>
        <EmptyState
          title={plan.crop ? `We only have a planting forecast for ${plan.crop} on this field so far` : "Not enough data"}
          className="max-w-[720px] px-5 py-4"
        >
          <p>
            {plan.crop
              ? `Best days, risk levels and soil water are worked out for ${plan.crop} only. We do not reuse those numbers for ${crop}: the right sowing days differ from crop to crop.`
              : "Best days and risk levels show here once the planting model has run for this field."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {plan.crop ? (
              <Button variant="secondary" size="sm" className="rounded-control!" onClick={() => selectCrop(plan.crop)}>
                <Icon name="calendar" />
                See the {plan.crop} forecast
              </Button>
            ) : null}
            {crop ? (
              <Link href={askHref(`When should I sow ${crop}?`)} className={LINK_BUTTON}>
                <Icon name="chat" />
                Ask about sowing {crop}
              </Link>
            ) : null}
            <Link href={compareHref} className={LINK_BUTTON}>
              <Icon name="compare" />
              Compare rotations
            </Link>
          </div>
        </EmptyState>
      </div>
    );
  }

  // ---- The forecast crop, but the days are missing or malformed.
  if (!selected) {
    return (
      <div className="space-y-6">
        <CropSelector crops={crops} selected={crop} forecastCrop={plan.crop} onSelect={selectCrop} />
        <h1 className="text-[40px]">When to sow {plan.crop}</h1>
        <EmptyState className="max-w-[720px] px-5 py-4">
          {plan.dropped > 0
            ? `The planting days in the data for ${field.name} are not in the shape we expect (a date, a risk from 0 to 1, a level and reasons), so we are not drawing them.`
            : `The data for ${field.name} lists no planting days for ${plan.crop} yet.`}
        </EmptyState>
      </div>
    );
  }

  const n = days.length;
  const first = days[0].date;
  const last = days[n - 1].date;
  const passed = today ? days.filter((d) => d.date < today).length : 0;
  const bestPassed = !!today && !!best && best.date < today;
  // Rain summed over the planting days from the forecast, only when it covers every one of them.
  const forecastRainMm = read?.totalMm ?? null;
  // The key to the rows under each tile's risk: "rain", "high and low" or "rain, then high and low".
  const tileExtras = [read?.showRain ? "rain" : null, read?.showTemps ? "high and low" : null].filter(Boolean).join(", then ");
  const forecastLabel =
    status.kind === "live" || status.kind === "snapshot"
      ? `${STATUS_WORD[status.kind]}${status.source ? `: ${status.source.dataset}` : ""}`
      : null;
  const sources: Source[] = [
    ...((status.kind === "live" || status.kind === "snapshot") && status.source ? [status.source] : []),
    ...(savedAnswer?.sources ?? []),
  ];

  return (
    <div className="space-y-6">
      <CropSelector crops={crops} selected={crop} forecastCrop={plan.crop} onSelect={selectCrop} />

      <header>
        {best ? (
          <>
            <h1 className="text-[40px]">
              Best day to sow {plan.crop}: <span className="whitespace-nowrap text-field-green">{formatDay(best.date)}</span>
            </h1>
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[17px] text-loam-2">
              <span>
                <span className="figure font-medium text-loam">{percentLabel(riskPercent(best.risk))}</span> chance of a damaging
                dry spell if you sow that day{plan.bestIsLowest ? `, the lowest of these ${n} days` : ""}.
              </span>
              <RiskLevel level={best.level} />
            </p>
            {dryEntry || plan.modelNote ? (
              <p className="mt-2 max-w-[40em] text-[15px] leading-snug text-muted">
                {dryEntry ? (
                  <>
                    <span className="font-medium text-loam-2">{dryEntry.term}:</span> {dryEntry.plain}
                  </>
                ) : null}
                {plan.modelNote ? (
                  <>
                    {dryEntry ? " " : null}
                    {isSample ? (
                      <span className="me-1.5 inline-block rounded-full border border-dashed border-line px-2 align-[1px] text-[13px] leading-[18px] text-loam-2">
                        Sample data
                      </span>
                    ) : null}
                    {plan.modelNote}
                  </>
                ) : null}
              </p>
            ) : null}
            {plan.counts.low === 0 ? (
              <p className="mt-2 text-[15px] text-loam-2">
                None of these {n} days is rated low risk, so even the best day carries real risk. It may be worth waiting,
                or talking it over with your extension agent.
              </p>
            ) : null}
          </>
        ) : (
          <>
            <h1 className="text-[40px]">When to sow {plan.crop}</h1>
            <EmptyState className="mt-4 max-w-[720px]">
              {plan.bestDate
                ? `The field data names ${plan.bestDate} as the best day, but that date is not one of the ${n} days below, so we are not naming a best day.`
                : "The field data does not name a best day, so we are not naming one. The risk for each day is below."}
            </EmptyState>
          </>
        )}
      </header>

      <section aria-labelledby={`${detailId}-title`} className={`${CARD_CLASS} p-5`}>
        <div className="flex items-start justify-between gap-8">
          <div className="min-w-0">
            <h2 id={`${detailId}-title`} className="text-[21px]">
              Sowing risk for {plan.crop}, {shortDay(first)} to {shortDay(last)}
            </h2>
            <p className="mt-1 text-[15px] text-loam-2">
              {countsInWords(plan.counts)}. Pick a day to see why.
              {weatherState === "ready" && tileExtras ? ` Under each risk: ${tileExtras}.` : ""}
            </p>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-2 text-right">
            {isSample ? (
              <span className="inline-flex h-7 items-center rounded-full border border-dashed border-line px-3 text-[13px] text-loam-2">
                Sample data
              </span>
            ) : null}
            <div aria-live="polite">
              {status.kind === "loading" ? (
                <LoadingState label={STATUS_WORD.loading} className="justify-end text-[14px]" />
              ) : (
                <>
                  <p className="flex items-center justify-end gap-2 text-[14px] font-medium text-loam">
                    <span aria-hidden="true" className={`size-2 rounded-full ${STATUS_DOT[status.kind]}`} />
                    {STATUS_WORD[status.kind]}
                  </p>
                  <p className="mt-0.5 text-[13px] text-muted">
                    {status.kind === "none"
                      ? "No live forecast right now"
                      : `${status.source?.dataset ?? "Forecast"}${
                          status.fetched ? `, ${status.kind === "live" ? "fetched" : "saved"} ${status.fetched}` : ""
                        }`}
                  </p>
                </>
              )}
            </div>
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

        <div className="mt-4">
          <DayCalendar
            days={days}
            bestDate={best?.date ?? null}
            selectedDate={selected.date}
            onSelect={setPicked}
            weather={read?.byDate ?? {}}
            weatherState={weatherState}
            showRain={read?.showRain ?? false}
            showTemps={read?.showTemps ?? false}
            today={today}
            label={`Sowing risk for ${plan.crop}, day by day. Pick a day to see why.`}
            controls={detailId}
          />
        </div>

        <DayDetail
          id={detailId}
          day={selected}
          isBest={selected.date === best?.date}
          isPast={!!today && selected.date < today}
          crop={plan.crop}
          glossary={glossary}
          weather={read?.byDate[selected.date]}
          weatherState={weatherState}
          forecastLabel={forecastLabel}
          forecastAnswered={read !== null}
        />

        <div className="mt-5 space-y-1.5 border-t border-line pt-4">
          <p className="max-w-[92ch] text-[15px] leading-snug text-loam-2">
            Risk is the chance of a damaging dry spell after sowing. The levels come from the planting model saved with
            your field data and do not change with the live forecast. This is advice from a forecast, and you decide when
            to sow.
          </p>
          {read !== null && read.covered === 0 ? (
            <p className="text-[15px] leading-snug text-loam-2">
              The forecast we got does not cover these {n} days, so the tiles show the saved field data only.
            </p>
          ) : null}
          {read !== null && read.covered > 0 && forecastRainMm === null ? (
            <p className="text-[15px] leading-snug text-loam-2">
              The forecast has rain for {read.rainDays} of these {n} days, so the soil water gauge keeps the rain total saved
              with your field data.
            </p>
          ) : null}
          {plan.dropped > 0 ? (
            <p className="text-[15px] leading-snug text-loam-2">
              {plan.dropped} {plan.dropped === 1 ? "day" : "days"} in the field data could not be read and {plan.dropped === 1 ? "is" : "are"} left out.
            </p>
          ) : null}
          <SourceCaption
            sources={sources}
            note={`Risk levels: Exo Crop planting model, saved with the data for ${field.name}.${
              isSample ? " Sample data for now: placeholder numbers until the pipeline writes the real ones." : ""
            }`}
          />
        </div>
      </section>

      <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-start gap-6">
        <div className="min-w-0">
          {plan.bucket ? (
            <SoilBucket
              bucket={plan.bucket}
              crop={plan.crop}
              bestDate={best?.date ?? selected.date}
              forecastMm={forecastRainMm}
              forecastSource={forecastRainMm !== null && status.kind === "live" ? "live" : "saved"}
              glossary={glossary}
            />
          ) : (
            <EmptyState>
              The soil water numbers for {field.name} are missing from the field data, so the soil water gauge is not drawn.
            </EmptyState>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <HowSure
            modelNote={plan.modelNote}
            isSample={isSample}
            day={selected}
            forecastSentence={statusSentence(status)}
            glossary={glossary}
          />
          {!isBaseline(scenario) ? (
            <p className="px-1 text-[14px] leading-snug text-muted">
              The what-if you picked ({scenario.name}) changes the rotation scores in Compare. It does not change this {n}-day
              planting forecast.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Link href={askHref(savedAnswer?.question ?? `When should I sow ${plan.crop}?`)} className={LINK_BUTTON}>
              <Icon name="chat" />
              Ask about this
            </Link>
            <Link href={compareHref} className={LINK_BUTTON}>
              <Icon name="compare" />
              Compare rotations
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
