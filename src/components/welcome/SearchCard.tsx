"use client";

// The search card: an accessible two-tab control (Address, Field ID), the match list, the fields
// near the searched spot, and every loading, sample and failure message. It holds no search
// state of its own: FindField passes everything in and handles every event.

import Link from "next/link";
import { useEffect, useId, useRef, type FormEvent, type KeyboardEvent, type ReactNode } from "react";

import { Button } from "@/components/shared/Button";
import { CARD_CLASS } from "@/components/shared/Card";
import { Icon, type IconName } from "@/components/shared/Icon";
import { formatAcres } from "@/components/shared/format";
import { fieldHref } from "@/components/shared/nav";
import type { GeocodeMatch } from "@/components/shared/routes";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/States";
import { rotationInWords } from "@/components/welcome/ExampleFields";
import { RotationName } from "@/components/shared/RotationName";
import { useLocale, useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/translate";

export type SearchTab = "address" | "id";
export type Busy = "geocode" | "nearby" | "locate" | "field-id" | null;
export type Notice = {
  tone: "empty" | "error";
  title: string;
  body: string;
  /** "analyse-spot" adds an "Analyze this spot" button to the notice: the way on when there are no field outlines. */
  action?: "analyse-spot";
};

/**
 * The example rows are a short list: more than this crowds the card, and the examples section below
 * lists them all. Five rows, one from each of the first five regions, fill the card to the height
 * of the map beside it.
 */
export const MAX_EXAMPLE_ROWS = 5;
export type NearbyRow = {
  csbid: string;
  /** "62 acres", or null when the size is unknown. */
  acres: string | null;
  county: string;
  /** "at this spot", "1.3 mi away". */
  away: string;
  /** "2025: corn", or null when there is no crop history. */
  lastCrop: string | null;
};

/** One example field in the card's "Or open an example field" list (a demo field from data/fields). */
export type ExampleRow = {
  id: string;
  county: string;
  /** "Corn → Soybean", spoken as "Corn, then soybean". */
  rotationLabel: string;
  acres?: number;
  /** "Choluteca, Honduras": where it is, when the data says more than the county. */
  place?: string;
};

/** Element ids FindField uses to move focus to the input that needs attention. */
export const ADDRESS_INPUT_ID = "welcome-address";
export const FIELD_ID_INPUT_ID = "welcome-field-id";

const BUSY_LABEL: Record<Exclude<Busy, null>, MessageKey> = {
  geocode: "welcome.search.busy.geocode",
  nearby: "welcome.search.busy.nearby",
  locate: "welcome.search.busy.locate",
  "field-id": "welcome.search.busy.fieldId",
};

export const SAMPLE_TEXT: MessageKey = "welcome.search.sample";

const TABS: { id: SearchTab; label: MessageKey; icon: IconName }[] = [
  { id: "address", label: "welcome.search.tab.address", icon: "pin" },
  { id: "id", label: "welcome.search.tab.id", icon: "field" },
];

const INPUT_CLASS =
  "mt-1.5 h-12 w-full rounded-control border border-line bg-paper px-4 text-base text-loam " +
  "placeholder:text-muted transition-[border-color,box-shadow] duration-150 hover:border-sage " +
  "focus-visible:border-teal focus-visible:rounded-control! aria-[invalid=true]:border-clay";

export type SearchCardProps = {
  className?: string;
  tab: SearchTab;
  onTab: (tab: SearchTab) => void;
  busy: Busy;

  query: string;
  onQuery: (value: string) => void;
  /** Matches for the query now in the box; null when there is nothing current to choose from. */
  matches: GeocodeMatch[] | null;
  matchIdx: number;
  onMatchIdx: (index: number) => void;
  onSubmitAddress: () => void;
  onUseLocation: () => void;

  idValue: string;
  onIdValue: (value: string) => void;
  idError: string | null;
  onSubmitId: () => void;

  /** True when any result on screen is sample data: it must be labelled. */
  sample: boolean;
  notice: Notice | null;

  nearbyLabel: string | null;
  /** The heading over the list: "Fields near ..." by default, "This field" after an ID lookup. */
  nearbyHeading?: string | null;
  nearby: NearbyRow[];
  /** How many more fields are on the map than are listed. */
  nearbyMore: number;
  /** True once a search for fields has finished (so "none found" can be said). */
  nearbyDone: boolean;
  selectedCsbid: string | null;
  onPickNearby: (csbid: string) => void;
  /** Opens the live analysis for the searched point itself (no USDA field needed). Absent when the point has no usable coordinates. */
  onAnalyseSpot?: () => void;
  /** True only when a field could not be opened at all (its position is unreadable): say so here, next to the search. */
  notAnalysed?: boolean;
  /** One plain sentence read out by screen readers when a search finishes; empty while busy. */
  announce?: string;
  /** The example fields, listed at the foot of the card until a search says something. */
  examples?: readonly ExampleRow[];
};

/** The example rows fill the card until a search starts; any loading line, result or notice replaces them. */
export function showsExampleRows(
  state: Pick<SearchCardProps, "examples" | "busy" | "notice" | "matches" | "nearby" | "nearbyDone" | "notAnalysed">,
): boolean {
  return (
    (state.examples?.length ?? 0) > 0 &&
    !state.busy &&
    !state.notice &&
    !state.notAnalysed &&
    !(state.matches && state.matches.length > 0) &&
    state.nearby.length === 0 &&
    !state.nearbyDone
  );
}

function ExamplesLink({ children, className = "mt-2" }: { children?: ReactNode; className?: string }) {
  const t = useT();
  return (
    <a href="#examples" className={`${className} inline-flex items-center gap-1.5 font-medium`}>
      {children ?? t("welcome.search.seeExamples")}
      <Icon name="arrowRight" size={16} />
    </a>
  );
}

/** What a notice offers next: "Analyze this spot" when there are no field outlines, and always the example fields. */
function NoticeActions({ notice, onAnalyseSpot }: { notice: Notice; onAnalyseSpot?: () => void }) {
  const t = useT();
  if (notice.action === "analyse-spot" && onAnalyseSpot) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <Button size="sm" onClick={onAnalyseSpot}>
          {t("welcome.find.analyseSpot")}
          <Icon name="arrowRight" />
        </Button>
        <ExamplesLink className="" />
      </div>
    );
  }
  return (
    <div>
      <ExamplesLink />
    </div>
  );
}

export function SearchCard(props: SearchCardProps) {
  const {
    tab,
    onTab,
    busy,
    query,
    onQuery,
    matches,
    matchIdx,
    onMatchIdx,
    onSubmitAddress,
    onUseLocation,
    idValue,
    onIdValue,
    idError,
    onSubmitId,
    sample,
    notice,
    nearbyLabel,
    nearby,
    nearbyMore,
    selectedCsbid,
    onPickNearby,
    onAnalyseSpot,
  } = props;
  const tr = useT();
  const locale = useLocale();
  const nearbyHeading = props.nearbyHeading ?? (nearbyLabel ? tr("welcome.find.fieldsNear", { place: nearbyLabel }) : "");
  const notAnalysed = props.notAnalysed ?? false;
  const announce = props.announce ?? "";
  const examples = (props.examples ?? []).slice(0, MAX_EXAMPLE_ROWS);
  const showExamples = showsExampleRows(props);

  const uid = useId();
  const tabRefs = useRef<Partial<Record<SearchTab, HTMLButtonElement | null>>>({});
  const tabId = (t: SearchTab) => `${uid}-tab-${t}`;
  const panelId = (t: SearchTab) => `${uid}-panel-${t}`;

  // Safety net: when a search finishes, make sure its status (sample label, notice) is in view,
  // even when the card is short and has scrolled.
  const statusRef = useRef<HTMLDivElement>(null);
  const wasBusy = useRef(false);
  useEffect(() => {
    if (busy === null && wasBusy.current) statusRef.current?.scrollIntoView({ block: "nearest" });
    wasBusy.current = busy !== null;
  }, [busy]);

  function moveTab(next: SearchTab) {
    onTab(next);
    tabRefs.current[next]?.focus();
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const at = TABS.findIndex((t) => t.id === tab);
    let to = -1;
    if (event.key === "ArrowRight") to = (at + 1) % TABS.length;
    else if (event.key === "ArrowLeft") to = (at - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") to = 0;
    else if (event.key === "End") to = TABS.length - 1;
    if (to < 0) return;
    event.preventDefault();
    moveTab(TABS[to].id);
  }

  const submit = (run: () => void) => (event: FormEvent) => {
    event.preventDefault();
    run();
  };

  return (
    <div className={`${CARD_CLASS} flex min-h-0 flex-col ${props.className ?? ""}`}>
      <div role="tablist" aria-label={tr("welcome.search.tablistLabel")} className="flex shrink-0 gap-1 border-b border-line px-2">
        {TABS.map((t) => {
          const active = t.id === tab;
          return (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[t.id] = el;
              }}
              type="button"
              role="tab"
              id={tabId(t.id)}
              aria-selected={active}
              aria-controls={panelId(t.id)}
              tabIndex={active ? 0 : -1}
              onClick={() => onTab(t.id)}
              onKeyDown={onTabKeyDown}
              className={`relative -mb-px inline-flex h-12 items-center gap-2 border-b-2 px-3 text-base font-medium transition-colors duration-150 ${
                active
                  ? "border-teal text-loam"
                  : "border-transparent text-muted hover:text-loam"
              }`}
            >
              <Icon name={t.icon} className={active ? "text-teal" : ""} />
              {tr(t.label)}
            </button>
          );
        })}
      </div>

      {/* The body scrolls on its own when results are long, so the map and its Open button stay put.
          Order matters at 1280x720: the form, then the status (loading, sample label, notices), and
          only then the lists, so a slow call and the sample label are never pushed out of view. */}
      <div className="-m-1 min-h-0 flex-1 overflow-y-auto p-1">
        <div className="p-5">
          <div role="tabpanel" id={panelId("address")} aria-labelledby={tabId("address")} hidden={tab !== "address"}>
            <form onSubmit={submit(onSubmitAddress)} noValidate>
              <label htmlFor={ADDRESS_INPUT_ID} className="block text-base font-medium text-loam">
                {tr("welcome.search.address.label")}
              </label>
              <input
                id={ADDRESS_INPUT_ID}
                name="address"
                type="text"
                value={query}
                onChange={(e) => onQuery(e.target.value)}
                autoComplete="off"
                enterKeyHint="search"
                placeholder={tr("welcome.search.address.placeholder")}
                aria-describedby={`${ADDRESS_INPUT_ID}-hint`}
                className={INPUT_CLASS}
              />
              <p id={`${ADDRESS_INPUT_ID}-hint`} className="mt-1.5 text-base leading-snug text-muted">
                {tr("welcome.search.address.hint")}
              </p>

              {/* Never disabled while a search runs: focus stays put, and a location prompt that is
                  never answered cannot lock the card. Older answers are dropped by FindField. */}
              <div className="mt-4 flex flex-wrap gap-3">
                <Button type="submit">
                  <Icon name="search" />
                  {tr("welcome.search.address.submit")}
                </Button>
                <Button type="button" variant="secondary" onClick={onUseLocation}>
                  <Icon name="locate" />
                  {tr("welcome.search.address.locate")}
                </Button>
              </div>
            </form>
          </div>

          <div role="tabpanel" id={panelId("id")} aria-labelledby={tabId("id")} hidden={tab !== "id"}>
            <form onSubmit={submit(onSubmitId)} noValidate>
              <label htmlFor={FIELD_ID_INPUT_ID} className="block text-base font-medium text-loam">
                {tr("welcome.search.id.label")}
              </label>
              <input
                id={FIELD_ID_INPUT_ID}
                name="field-id"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={idValue}
                onChange={(e) => onIdValue(e.target.value)}
                aria-invalid={idError ? true : undefined}
                aria-describedby={`${FIELD_ID_INPUT_ID}-hint${idError ? ` ${FIELD_ID_INPUT_ID}-error` : ""}`}
                placeholder="371825010377646"
                className={`${INPUT_CLASS} figure`}
              />
              <p id={`${FIELD_ID_INPUT_ID}-hint`} className="mt-1.5 text-base leading-snug text-muted">
                {tr("welcome.search.id.hint")}{" "}
                <span className="figure text-loam-2">371825010377646</span>
              </p>
              {idError ? (
                <p id={`${FIELD_ID_INPUT_ID}-error`} role="alert" className="mt-2 flex items-start gap-2 text-base font-medium text-loam">
                  <Icon name="alert" className="mt-0.5 text-clay" />
                  {idError}
                </p>
              ) : null}
              <div className="mt-4">
                <Button type="submit">
                  {tr("welcome.search.id.submit")}
                  <Icon name="arrowRight" />
                </Button>
              </div>
            </form>
          </div>

          {/* Status: loading, then any failure, then the sample label. Example fields are never
              blocked. The region is always in the DOM (never display:none) so screen readers
              announce what is inserted into it; the sr-only line sums up a finished search. */}
          <div ref={statusRef} aria-live="polite">
            <p className="sr-only">{announce}</p>
            {busy ? <LoadingState label={tr(BUSY_LABEL[busy])} className="mt-4 text-base" /> : null}
            {!busy && notice ? (
              <div className="mt-4">
                {notice.tone === "error" ? (
                  <ErrorState title={notice.title} action={<NoticeActions notice={notice} onAnalyseSpot={onAnalyseSpot} />}>
                    {notice.body}
                  </ErrorState>
                ) : (
                  <EmptyState title={notice.title}>
                    {notice.body}
                    <NoticeActions notice={notice} onAnalyseSpot={onAnalyseSpot} />
                  </EmptyState>
                )}
              </div>
            ) : null}
            {!busy && sample ? (
              <p className="mt-4 flex items-start gap-2 rounded-control bg-teal-soft px-3 py-2 text-base leading-snug text-loam">
                <Icon name="info" size={16} className="mt-[3px] shrink-0" />
                {tr(SAMPLE_TEXT)}
              </p>
            ) : null}
            {!busy && notAnalysed ? (
              <div className="mt-4">
                <EmptyState title={tr("welcome.find.cannotOpen")}>
                  {tr("welcome.search.notAnalysed")}
                  <br />
                  <ExamplesLink />
                </EmptyState>
              </div>
            ) : null}
          </div>

          {/* Address matches: below the status, outside the form (the radios submit nothing). */}
          {tab === "address" && matches && matches.length > 1 ? (
            <fieldset className="mt-4">
              <legend className="text-base font-medium text-loam">{tr("welcome.search.chooseMatch")}</legend>
              <ul className="mt-2 space-y-1.5">
                {matches.map((m, i) => (
                  <li key={`${m.lat},${m.lon},${m.label}`}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-control border border-line px-3 py-1.5 text-base transition-colors duration-150 hover:border-sage has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
                      <input
                        type="radio"
                        name="address-match"
                        checked={i === matchIdx}
                        onChange={() => onMatchIdx(i)}
                        className="size-4 shrink-0 accent-teal"
                      />
                      <span className="min-w-0 leading-snug">{m.label}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          ) : null}
          {tab === "address" && matches && matches.length === 1 ? (
            <p className="mt-4 flex items-start gap-2 text-base text-loam-2">
              <Icon name="check" className="mt-0.5 text-teal" />
              <span>
                <span className="font-medium text-loam">{tr("welcome.search.matched")} </span>
                {matches[0].label}
              </span>
            </p>
          ) : null}

          {/* No outlines at all is a notice above (with its own "Analyze this spot"), so the list
              appears only when there is something to pick. */}
          {nearbyLabel && !busy && nearby.length > 0 ? (
            <div className="mt-5 border-t border-line pt-4">
              <fieldset>
                <legend className="text-base font-medium text-loam">{nearbyHeading}</legend>
                <ul className="mt-2 space-y-1.5">
                  {nearby.map((row) => (
                    <li key={row.csbid}>
                      <label className="flex cursor-pointer items-center gap-3 rounded-control border border-line px-3 py-2 text-base transition-colors duration-150 hover:border-sage has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
                        <input
                          type="radio"
                          name="nearby-field"
                          checked={row.csbid === selectedCsbid}
                          onChange={() => onPickNearby(row.csbid)}
                          className="size-4 shrink-0 accent-teal"
                        />
                        <span className="min-w-0 flex-1 leading-snug">
                          <span className="font-medium">{row.acres ? <span className="figure">{row.acres}</span> : tr("welcome.find.field")}</span>
                          {row.county ? <span className="text-loam-2"> {tr("welcome.search.inCounty", { county: row.county })}</span> : null}
                          {row.lastCrop ? <span className="block text-[14px] text-muted">{row.lastCrop}</span> : null}
                        </span>
                        <span className="shrink-0 text-[14px] text-muted">{row.away}</span>
                      </label>
                    </li>
                  ))}
                </ul>
                {nearbyMore > 0 ? (
                  <p className="mt-2 text-[14px] text-muted">
                    {tr("welcome.search.more", { count: nearbyMore })}
                  </p>
                ) : null}
                {onAnalyseSpot ? (
                  <p className="mt-3 text-base text-loam-2">
                    {tr("welcome.search.notThese")}{" "}
                    <button type="button" onClick={onAnalyseSpot} className="inline font-medium text-teal underline underline-offset-[3px] hover:text-loam">
                      {tr("welcome.search.analyseInstead")}
                    </button>
                  </p>
                ) : null}
              </fieldset>
            </div>
          ) : null}

          {/* The offline-safe way in: plain links, so the descent plays and no search is needed. */}
          {showExamples ? (
            <div className="mt-5 border-t border-line pt-4">
              <p id={`${uid}-examples`} className="text-base font-medium text-loam">
                {tr("welcome.search.orExample")}
              </p>
              <ul aria-labelledby={`${uid}-examples`} className="mt-2 space-y-2">
                {examples.map((example) => {
                  const acres = formatAcres(example.acres, locale);
                  return (
                    <li key={example.id}>
                      <Link
                        href={fieldHref(example.id, { fromWelcome: true })}
                        className="group grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-control border border-line px-3.5 py-1 text-loam no-underline transition-colors duration-150 hover:border-sage hover:bg-teal-soft"
                      >
                        <span className="col-start-1 row-start-1 truncate text-base font-medium leading-5">
                          {example.place ?? example.county}
                        </span>
                        <span className="col-span-2 row-start-2 text-[14px] leading-[18px] text-loam-2">
                          <RotationName name={rotationInWords(example.rotationLabel, tr)} />
                        </span>
                        <span className="col-start-2 row-start-1 flex items-center gap-3 justify-self-end">
                          {acres ? <span className="figure text-[14px] text-loam-2">{acres}</span> : null}
                          <span className="inline-flex items-center gap-1.5 text-base font-medium leading-5 text-teal">
                            {tr("welcome.search.open")}
                            <span className="sr-only"> {tr("welcome.search.openSr", { place: example.place ?? example.county })}</span>
                            <Icon name="arrowRight" className="transition-transform duration-200 group-hover:translate-x-0.5" />
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
