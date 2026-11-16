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
//
// Optional sign-in: a signed-in grower's crop pick is saved per field (fire and forget, never
// blocking) and, when the page opens without a ?crop= link, a saved pick that has a forecast here is
// put back. Signed out, offline or without Supabase set up, nothing of this runs.
// The memory is dormant while the data holds one forecast crop per field: supportedCrops returns
// [plan.crop], so CropSelector renders a plain label and never calls onSelect, and no saved crop
// could be put back. It takes effect once a field has two or more forecast crops, and no Supabase
// request is sent before then.

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useId, useState } from "react";

import { CropSelector } from "@/components/plant/CropSelector";
import { DayCalendar, type WeatherState } from "@/components/plant/DayCalendar";
import { DayDetail } from "@/components/plant/DayDetail";
import { forecastSource, formatFetched, readForecast, type ForecastRead } from "@/components/plant/forecastDays";
import { HowSure } from "@/components/plant/HowSure";
import { MethodNote } from "@/components/plant/MethodNote";
import {
  countsInWords,
  cropName,
  percentLabel,
  plantingAnswer,
  readPlanting,
  riskPercent,
  sameCrop,
  shortDay,
  supportedCrops,
} from "@/components/plant/planting";
import { SoilBucket } from "@/components/plant/SoilBucket";
import { openMeteoFallback, plantingSources } from "@/components/plant/sources";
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
import { isBaseline, scenarioFromParam, scenarioText } from "@/components/shared/scenarios";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { EmptyState, LoadingState } from "@/components/shared/States";
import type { LoadedField } from "@/lib/content";
import { useLocale, useT } from "@/lib/i18n/client";
import type { MessageKey, TFunction } from "@/lib/i18n/translate";
import { getFieldConfig, saveFieldConfig, useSession } from "@/lib/saved";
import type { Glossary, Source } from "@/lib/types";

export type PlantViewProps = { field: LoadedField; glossary: Glossary };

/** What we know about the forecast behind the tiles, in the words the grower sees. */
type ForecastStatus =
  | { kind: "loading" }
  | { kind: "none" }
  | { kind: "live" | "snapshot"; source: Source | null; fetched: string | null; read: ForecastRead };

const STATUS_WORD: Record<ForecastStatus["kind"], MessageKey> = {
  loading: "plant.status.loading",
  live: "plant.status.live",
  snapshot: "plant.status.snapshot",
  none: "plant.status.none",
};

const STATUS_DOT = {
  live: "bg-teal",
  snapshot: "bg-wheat",
  none: "border border-muted bg-paper",
} as const;

function statusSentence(status: ForecastStatus, t: TFunction): string {
  if (status.kind === "loading") return t("plant.sentence.loading");
  if (status.kind === "none") {
    return t("plant.sentence.none");
  }
  const name = status.source ? sourceLine(status.source) : t("plant.sentence.service");
  // When the forecast misses the planting days, the note under the calendar says so (once).
  if (status.kind === "live") {
    return status.fetched ? t("plant.sentence.liveAt", { name, at: status.fetched }) : t("plant.sentence.live", { name });
  }
  return status.fetched ? t("plant.sentence.savedAt", { name, at: status.fetched }) : t("plant.sentence.saved", { name });
}

const LINK_BUTTON = buttonClass("secondary", "sm");

/** The longest crop name that is saved or put back. */
const MAX_CROP_LENGTH = 64;

/** Fields whose saved crop was already looked up (or chosen by hand) on this page visit: once per field. */
const cropRestoreTried = new Set<string>();

/** Today as "YYYY-MM-DD" in the grower's time zone. Only ever called after mount. */
function localToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function PlantView({ field, glossary }: PlantViewProps) {
  const t = useT();
  const locale = useLocale();
  const info = fieldInfo(field, locale);
  const units = info.units;
  const params = useSearchParams();
  const scenarioParam = params.get("scenario");
  const scenario = scenarioFromParam(scenarioParam);
  const detailId = useId();
  // Signed-in grower, or null (signed out, still checking, or Supabase not set up).
  const session = useSession();
  const userId = session.ready && session.configured ? (session.user?.id ?? null) : null;

  const plan = readPlanting(field.planting);
  const crops = supportedCrops(plan);
  const requestedCrop = params.get("crop");
  // A crop other than the forecast crop was asked for (a link or the address bar): say so plainly.
  const asksOtherCrop = !!requestedCrop && plan.crop !== "" && !sameCrop(requestedCrop, plan.crop);
  // The data may not name the crop at all; the days are still real, so they are shown without a name.
  // Crop codes from the data ("corn") are shown in the reader's language ("maíz").
  const planCrop = plan.crop ? cropName(locale, plan.crop) : "";
  const cropText = planCrop || t("plant.yourCrop");
  const requestedText = requestedCrop ? cropName(locale, requestedCrop) : "";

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

  // Shows a crop by putting it in the address (the forecast crop needs no ?crop=). Saves nothing.
  function showCrop(next: string) {
    const href = fieldHref(field.id, {
      view: "plant",
      scenario: scenarioParam,
      crop: sameCrop(next, plan.crop) ? undefined : next,
    });
    // Next keeps useSearchParams in step with the native history API, so no server round trip.
    window.history.replaceState(null, "", href);
  }

  // The grower picked a crop: show it and, when signed in, remember it for this field. The save is
  // fire and forget (it never throws and never blocks), and it only runs from this click handler.
  function selectCrop(next: string) {
    showCrop(next);
    if (!userId) return;
    // A hand-made choice stands: the saved crop is not put back over it later on this visit.
    cropRestoreTried.add(`${userId}:${field.id}`);
    const crop = next.trim().slice(0, MAX_CROP_LENGTH);
    if (!crop || !(crops.some((c) => sameCrop(c, crop)) || sameCrop(requestedCrop, crop))) return;
    void saveFieldConfig(field.id, { plantCrop: crop });
  }

  // Puts a saved crop back, but only one that has a forecast here and is not the one already shown:
  // the page never lands on "no forecast for this crop" because of something remembered.
  // An effect event, so the effect below does not restart on every render.
  const restoreCrop = useEffectEvent((saved: string) => {
    const match = crops.find((c) => sameCrop(c, saved.trim().slice(0, MAX_CROP_LENGTH)));
    if (!match || sameCrop(match, plan.crop)) return;
    showCrop(match);
  });

  // Signed in: ask once per field for the crop saved last time. A ?crop= link wins, and so does any
  // pick made on this visit. With fewer than two forecast crops there is nothing to choose between,
  // so no request is sent. Never during render, and a slow or failed answer changes nothing (a failed
  // lookup is forgotten, so the next visit to this field asks again).
  useEffect(() => {
    if (!userId || requestedCrop || crops.length < 2) return;
    const key = `${userId}:${field.id}`;
    if (cropRestoreTried.has(key)) return;
    cropRestoreTried.add(key);
    let cancelled = false;
    let answered = false;
    getFieldConfig(field.id)
      .then((r) => {
        answered = true;
        if (cancelled) return;
        if (!r.ok) {
          // The lookup failed (offline, signed out): let the next run ask again. An ok answer, even
          // one with nothing saved, keeps the key.
          cropRestoreTried.delete(key);
          return;
        }
        if (!r.data || typeof r.data.plantCrop !== "string") return;
        // The address may have gained a crop while the answer was on its way.
        if (new URLSearchParams(window.location.search).has("crop")) return;
        restoreCrop(r.data.plantCrop);
      })
      .catch(() => {
        answered = true;
        if (!cancelled) cropRestoreTried.delete(key);
      });
    return () => {
      cancelled = true;
      // Left before an answer came (a remount, or a link arrived): let the next run ask again.
      if (!answered) cropRestoreTried.delete(key);
    };
  }, [userId, field.id, requestedCrop, crops.length]);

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
          fetched: formatFetched(answer.result.fetchedAt, locale),
          read: readForecast(answer.result, dates, units, locale),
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
      <Link href={askHref(savedAnswer?.question ?? (planCrop ? t("plant.askSow", { crop: planCrop }) : t("plant.askSowMine")))} className={LINK_BUTTON}>
        <Icon name="chat" />
        {t("plant.action.ask")}
      </Link>
      <Link href={compareHref} className={LINK_BUTTON}>
        <Icon name="compare" />
        {t("plant.action.compare")}
      </Link>
    </div>
  );

  // ---- No usable planting days: a live field the services had nothing for, or malformed days.
  if (!selected) {
    return (
      <div className="space-y-8">
        <header>
          <p className="eyebrow">{t("plant.eyebrow")}</p>
          <h1 className="mt-3 text-h1">{t("plant.title")}</h1>
          <FieldTag info={info} className="mt-4" />
        </header>
        <NotEnoughData field={field} part="planting" className="max-w-[44rem]">
          <p>
            {plan.dropped > 0
              ? t("plant.empty.badShape", { name: field.name })
              : t("plant.empty.noDays")}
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
          <p className="eyebrow">{t("plant.eyebrow")}</p>
          <h1 className="mt-3 text-h1">{t("plant.titleSow", { crop: requestedText })}</h1>
          <p className="mt-4 max-w-[46ch] text-lede text-loam-2">
            {t("plant.other.lede", { crop: requestedText, field: field.name, planted: planCrop })}
          </p>
        </header>
        <CropSelector crops={crops} selected="" onSelect={selectCrop} />
        <EmptyState title={t("plant.other.emptyTitle", { crop: planCrop })} className="max-w-[44rem] px-5 py-4">
          <p>
            {t("plant.other.emptyBody", { crop: planCrop, other: requestedText })}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => selectCrop(plan.crop)}>
              <Icon name="calendar" />
              {t("plant.other.see", { crop: planCrop })}
            </Button>
            <Link href={askHref(t("plant.askSow", { crop: requestedText }))} className={LINK_BUTTON}>
              <Icon name="chat" />
              {t("plant.other.ask", { crop: requestedText })}
            </Link>
            <Link href={compareHref} className={LINK_BUTTON}>
              <Icon name="compare" />
              {t("plant.action.compare")}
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
      ? `${t(STATUS_WORD[status.kind])}${status.source ? `: ${status.source.dataset}` : ""}`
      : null;

  // ---- Sources, as the field data says, minus the services that had nothing for this spot.
  // Rain history (NASA POWER) feeds the risk levels and the water in the soil; the USDA soil survey
  // sizes the bucket, and it covers the United States only.
  const cited = plantingSources(field, locale);
  const powerOk = missingSources(info, "risky-seasons", locale).length === 0;
  const ssurgoOk = missingSources(info, "soil", locale).length === 0 && units === "us";
  const forecastSrc: Source | null =
    status.kind === "live" || status.kind === "snapshot" ? (status.source ?? openMeteoFallback(locale)) : null;
  const sampleNote = isSample ? t("plant.sampleNote") : "";
  const analysedOn = info.live ? fetchedOn(info, locale) : null;
  const riskSources: Source[] = [...(savedAnswer?.sources ?? []), ...(powerOk ? [cited.power] : []), ...(forecastSrc ? [forecastSrc] : [])];
  const riskNote = [
    info.live
      ? analysedOn
        ? t("plant.riskNote.liveOn", { date: analysedOn })
        : t("plant.riskNote.live")
      : t("plant.riskNote.saved", { name: field.name }),
    powerOk ? "" : notEnoughDataReason(info, "risky-seasons", locale),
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
    ssurgoOk ? "" : notEnoughDataReason(info, "soil", locale),
    powerOk ? "" : notEnoughDataReason(info, "water-trend", locale),
    sampleNote,
  ]
    .filter(Boolean)
    .join(" ");

  // The forecast is missing for these days: say so once, next to the tiles, with the reason when a source is listed as down.
  const forecastGone = weatherState === "none";
  const forecastReason = missingSources(info, "forecast", locale).length > 0 ? notEnoughDataReason(info, "forecast", locale) : null;

  return (
    <div className="space-y-8">
      {/* ---- Hero row: the best day, the crop and one sentence why. */}
      <header className="space-y-5">
        {best ? (
          <div>
            <p className="eyebrow">{t("plant.eyebrow")}</p>
            <h1 className="mt-3 text-h1">
              <span className="sr-only">{t("plant.hero.srBest", { crop: cropText })}</span>
              {formatDay(best.date, locale)}
              <span aria-hidden="true" className="ms-4 align-[0.18em] text-h3 font-medium text-muted">
                {t("plant.hero.sow", { crop: cropText })}
              </span>
            </h1>
            <p className="mt-4 max-w-[52ch] text-lede text-loam-2">
              {t("plant.hero.chanceBefore", { crop: cropText })} <span className="figure font-medium text-loam">{percentLabel(riskPercent(best.risk))}</span>{" "}
              {t("plant.hero.chanceAfter")}{plan.bestIsLowest ? t("plant.hero.lowest", { n }) : ""}.
              {plan.counts.low === 0 ? (
                <span className="mt-2 block text-small">
                  {t("plant.hero.noneLow", { n })}
                </span>
              ) : null}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <RiskLevel level={best.level} />
              <FieldTag info={info} />
            </div>
          </div>
        ) : (
          <div>
            <p className="eyebrow">{t("plant.eyebrow")}</p>
            <h1 className="mt-3 text-h1">{t("plant.titleSow", { crop: cropText })}</h1>
            <FieldTag info={info} className="mt-4" />
            <EmptyState className="mt-4 max-w-[44rem]">
              {plan.bestDate
                ? t("plant.hero.bestNotListed", { date: plan.bestDate, n })
                : t("plant.hero.noBest")}
            </EmptyState>
          </div>
        )}
        <CropSelector crops={crops} selected={plan.crop} onSelect={selectCrop} />
      </header>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] min-[1440px]:grid-cols-[minmax(0,1fr)_21rem]">
        {/* ---- Main column: the calendar and the selected day, then the method note. */}
        <div className="min-w-0 space-y-6">
          <section aria-labelledby={`${detailId}-title`} className={`${CARD_CLASS} p-4 sm:p-6`}>
            <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:gap-6">
              <div className="min-w-0">
                <h2 id={`${detailId}-title`} className="text-h4">
                  {plan.crop
                    ? t("plant.cal.headingCrop", { crop: planCrop, first: shortDay(first, locale), last: shortDay(last, locale) })
                    : t("plant.cal.heading", { first: shortDay(first, locale), last: shortDay(last, locale) })}
                </h2>
                <p className="mt-1 text-small text-loam-2">
                  {countsInWords(plan.counts, t)}. {t("plant.cal.pick")}
                  {weatherState === "ready" && read?.showRain ? t("plant.cal.rainRow") : ""}
                </p>
              </div>

              <div aria-live="polite" className="shrink-0 sm:text-right">
                {status.kind === "loading" ? (
                  <LoadingState label={t(STATUS_WORD.loading)} className="text-[14px] sm:justify-end" />
                ) : (
                  <>
                    <p className="flex items-center gap-2 text-[14px] font-medium text-loam sm:justify-end">
                      <span aria-hidden="true" className={`size-2 rounded-full ${STATUS_DOT[status.kind]}`} />
                      {t(STATUS_WORD[status.kind])}
                    </p>
                    <p className="mt-0.5 text-caption text-muted">
                      {status.kind === "none"
                        ? t("plant.status.pastOnly")
                        : `${status.source?.dataset ?? t("plant.status.forecast")}${
                            status.fetched ? t(status.kind === "live" ? "plant.status.fetchedAt" : "plant.status.savedAt", { at: status.fetched }) : ""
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
                  {passed === n ? t("plant.passed.all", { n }) : t("plant.passed.some", { passed, n })} {t("plant.passed.body")}
                  {bestPassed && best ? t("plant.passed.bestBehind", { date: formatDay(best.date, locale) }) : ""}{t("plant.passed.end")}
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
                label={plan.crop ? t("plant.cal.labelCrop", { crop: planCrop }) : t("plant.cal.label")}
                controls={detailId}
              />
            </div>

            {forecastGone ? (
              <p className="mt-4 flex items-start gap-2 text-caption text-muted">
                <Icon name="cloud" size={16} className="mt-px text-muted" />
                <span>
                  {t("plant.forecastGone")}
                  {forecastReason ? ` ${forecastReason}` : ""}
                </span>
              </p>
            ) : null}

            <DayDetail
              id={detailId}
              day={selected}
              isBest={selected.date === best?.date}
              isPast={!!today && selected.date < today}
              crop={cropText}
              glossary={glossary}
              weather={read?.byDate[selected.date]}
              weatherState={weatherState}
              forecastLabel={forecastLabel}
              forecastAnswered={read !== null}
            />

            <div className="mt-6 space-y-2 border-t border-line pt-4">
              <div className="max-w-[46em] space-y-1.5 text-small text-loam-2">
                <p>
                  {t("plant.note.risk")}
                </p>
                {read !== null && read.covered === 0 ? (
                  <p>{t("plant.note.notCovered", { n })}</p>
                ) : null}
                {read !== null && read.covered > 0 && forecastRainMm === null ? (
                  <p>
                    {t("plant.note.partialRain", { rain: read.rainDays, n })}
                  </p>
                ) : null}
                {plan.dropped > 0 ? (
                  <p>
                    {t(plan.dropped === 1 ? "plant.note.dropped.one" : "plant.note.dropped.other", { count: plan.dropped })}
                  </p>
                ) : null}
              </div>
              {dryEntry ? (
                <p className="max-w-[46em] text-caption text-muted">
                  <span className="font-medium text-loam-2">{dryEntry.term}:</span> {dryEntry.plain}
                </p>
              ) : null}
              <SourceCaption sources={riskSources} note={riskNote} />
            </div>
          </section>

          <MethodNote units={units} />
        </div>

        {/* ---- Side column: the soil water bucket and how sure we are. */}
        <aside aria-label={t("plant.aside.label")} className="min-w-0 space-y-6">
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
                forecastWindow={{ first: shortDay(first, locale), last: shortDay(last, locale), days: n }}
                glossary={glossary}
                sources={bucketSources}
                sourceNote={bucketNote}
              />
            ) : (
              <section aria-label={t("plant.bucket.label")}>
                <p className="eyebrow">{t("plant.bucket.eyebrow")}</p>
                <h2 className="mt-1.5 text-h4">{t("plant.bucket.title")}</h2>
                <NotEnoughData field={field} part="planting" className="mt-4">
                  {t("plant.bucket.noData")}
                </NotEnoughData>
              </section>
            )}
          </div>

          <HowSure
            modelNote={plan.modelNote}
            isSample={isSample}
            day={selected}
            forecastSentence={statusSentence(status, t)}
            glossary={glossary}
          />
        </aside>
      </div>

      {!isBaseline(scenario) ? (
        <p className="px-1 text-small text-muted">
          {t("plant.scenarioNote", { name: scenarioText(scenario, locale).name, n })}
        </p>
      ) : null}

      {actions}
    </div>
  );
}
