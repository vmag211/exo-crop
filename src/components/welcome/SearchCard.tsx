"use client";

// The search card: an accessible two-tab control (Address, Field ID), the match list, the fields
// near the searched spot, and every loading, sample and failure message. It holds no search
// state of its own: FindField passes everything in and handles every event.

import { useId, useRef, type FormEvent, type KeyboardEvent, type ReactNode } from "react";

import { Button } from "@/components/shared/Button";
import { CARD_CLASS } from "@/components/shared/Card";
import { Icon, type IconName } from "@/components/shared/Icon";
import type { GeocodeMatch } from "@/components/shared/routes";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/States";
import { coveredCounties } from "@/components/welcome/geo";

export type SearchTab = "address" | "id";
export type Busy = "geocode" | "nearby" | "locate" | "field-id" | null;
export type Notice = { tone: "empty" | "error"; title: string; body: string };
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

/** Element ids FindField uses to move focus to the input that needs attention. */
export const ADDRESS_INPUT_ID = "welcome-address";
export const FIELD_ID_INPUT_ID = "welcome-field-id";

const BUSY_LABEL: Record<Exclude<Busy, null>, string> = {
  geocode: "Looking up that address",
  nearby: "Finding fields near here",
  locate: "Getting your location",
  "field-id": "Looking up that field",
};

export const SAMPLE_TEXT = "Sample result: field search is not connected yet";

const TABS: { id: SearchTab; label: string; icon: IconName }[] = [
  { id: "address", label: "Address", icon: "pin" },
  { id: "id", label: "Field ID", icon: "field" },
];

const INPUT_CLASS =
  "mt-1.5 h-12 w-full rounded-control border border-line bg-paper px-4 text-base text-loam " +
  "placeholder:text-muted transition-[border-color,box-shadow] duration-150 hover:border-sage " +
  "focus-visible:border-field-green focus-visible:rounded-control! aria-[invalid=true]:border-clay";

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
  nearby: NearbyRow[];
  /** How many more fields are on the map than are listed. */
  nearbyMore: number;
  /** True once a search for fields has finished (so "none found" can be said). */
  nearbyDone: boolean;
  selectedCsbid: string | null;
  onPickNearby: (csbid: string) => void;
};

function ExamplesLink({ children = "See the example fields" }: { children?: ReactNode }) {
  return (
    <a href="#examples" className="mt-2 inline-flex items-center gap-1.5 font-medium">
      {children}
      <Icon name="arrowRight" size={16} />
    </a>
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
    nearbyDone,
    selectedCsbid,
    onPickNearby,
  } = props;

  const uid = useId();
  const tabRefs = useRef<Partial<Record<SearchTab, HTMLButtonElement | null>>>({});
  const tabId = (t: SearchTab) => `${uid}-tab-${t}`;
  const panelId = (t: SearchTab) => `${uid}-panel-${t}`;
  const working = busy !== null;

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
      <div role="tablist" aria-label="How do you want to find your field?" className="flex shrink-0 gap-1 border-b border-line px-2">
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
                  ? "border-field-green text-loam"
                  : "border-transparent text-muted hover:text-loam"
              }`}
            >
              <Icon name={t.icon} className={active ? "text-field-green" : ""} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* The body scrolls on its own when results are long, so the map and its Open button stay put. */}
      <div className="-m-1 min-h-0 flex-1 overflow-y-auto p-1">
        <div className="p-5">
          <div role="tabpanel" id={panelId("address")} aria-labelledby={tabId("address")} hidden={tab !== "address"}>
            <form onSubmit={submit(onSubmitAddress)} noValidate>
              <label htmlFor={ADDRESS_INPUT_ID} className="block text-[15px] font-medium text-loam">
                Farm or field address
              </label>
              <input
                id={ADDRESS_INPUT_ID}
                name="address"
                type="text"
                value={query}
                onChange={(e) => onQuery(e.target.value)}
                autoComplete="off"
                enterKeyHint="search"
                placeholder="Street, town, state"
                aria-describedby={`${ADDRESS_INPUT_ID}-hint`}
                className={INPUT_CLASS}
              />
              <p id={`${ADDRESS_INPUT_ID}-hint`} className="mt-1.5 text-[14px] leading-snug text-muted">
                Covers {coveredCounties()} counties in North Carolina for now.
              </p>

              {matches && matches.length > 1 ? (
                <fieldset className="mt-4">
                  <legend className="text-[15px] font-medium text-loam">Choose the best match</legend>
                  <ul className="mt-2 space-y-1.5">
                    {matches.map((m, i) => (
                      <li key={`${m.lat},${m.lon},${m.label}`}>
                        <label className="flex cursor-pointer items-center gap-3 rounded-control border border-line px-3 py-2.5 text-[15px] transition-colors duration-150 hover:border-sage has-[:checked]:border-field-green has-[:checked]:bg-sage-soft">
                          <input
                            type="radio"
                            name="address-match"
                            checked={i === matchIdx}
                            onChange={() => onMatchIdx(i)}
                            className="size-4 shrink-0 accent-field-green"
                          />
                          <span className="min-w-0 leading-snug">{m.label}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </fieldset>
              ) : null}
              {matches && matches.length === 1 ? (
                <p className="mt-3 flex items-start gap-2 text-[15px] text-loam-2">
                  <Icon name="check" className="mt-0.5 text-field-green" />
                  <span>
                    <span className="font-medium text-loam">Matched: </span>
                    {matches[0].label}
                  </span>
                </p>
              ) : null}

              <div className="mt-4 flex flex-wrap gap-3">
                <Button type="submit" disabled={working}>
                  <Icon name="search" />
                  Find fields near here
                </Button>
                <Button type="button" variant="secondary" disabled={working} onClick={onUseLocation}>
                  <Icon name="locate" />
                  Use my location
                </Button>
              </div>
            </form>
          </div>

          <div role="tabpanel" id={panelId("id")} aria-labelledby={tabId("id")} hidden={tab !== "id"}>
            <form onSubmit={submit(onSubmitId)} noValidate>
              <label htmlFor={FIELD_ID_INPUT_ID} className="block text-[15px] font-medium text-loam">
                USDA field ID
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
              <p id={`${FIELD_ID_INPUT_ID}-hint`} className="mt-1.5 text-[14px] leading-snug text-muted">
                A 15-digit ID from USDA Crop Sequence Boundaries, for example{" "}
                <span className="figure text-loam-2">371825010377646</span>
              </p>
              {idError ? (
                <p id={`${FIELD_ID_INPUT_ID}-error`} role="alert" className="mt-2 flex items-start gap-2 text-[15px] font-medium text-loam">
                  <Icon name="alert" className="mt-0.5 text-clay" />
                  {idError}
                </p>
              ) : null}
              <div className="mt-4">
                <Button type="submit" disabled={working}>
                  Open field
                  <Icon name="arrowRight" />
                </Button>
              </div>
            </form>
          </div>

          {/* Status: loading, then sample label, then any failure. Example fields are never blocked. */}
          <div aria-live="polite" className="empty:hidden">
            {busy ? <LoadingState label={BUSY_LABEL[busy]} className="mt-4 text-[15px]" /> : null}
            {!busy && notice ? (
              <div className="mt-4">
                {notice.tone === "error" ? (
                  <ErrorState title={notice.title} action={<ExamplesLink />}>
                    {notice.body}
                  </ErrorState>
                ) : (
                  <EmptyState title={notice.title}>
                    {notice.body}
                    <br />
                    <ExamplesLink />
                  </EmptyState>
                )}
              </div>
            ) : null}
            {!busy && sample ? (
              <p className="mt-4 flex items-start gap-2 rounded-control bg-sage-soft px-3 py-2 text-[14px] leading-snug text-loam">
                <Icon name="info" size={16} className="mt-0.5" />
                {SAMPLE_TEXT}
              </p>
            ) : null}
          </div>

          {nearbyLabel && !busy ? (
            <div className="mt-5 border-t border-line pt-4">
              {nearby.length > 0 ? (
                <fieldset>
                  <legend className="text-[15px] font-medium text-loam">Fields near {nearbyLabel}</legend>
                  <ul className="mt-2 space-y-1.5">
                    {nearby.map((row) => (
                      <li key={row.csbid}>
                        <label className="flex cursor-pointer items-center gap-3 rounded-control border border-line px-3 py-2.5 text-[15px] transition-colors duration-150 hover:border-sage has-[:checked]:border-field-green has-[:checked]:bg-sage-soft">
                          <input
                            type="radio"
                            name="nearby-field"
                            checked={row.csbid === selectedCsbid}
                            onChange={() => onPickNearby(row.csbid)}
                            className="size-4 shrink-0 accent-field-green"
                          />
                          <span className="min-w-0 flex-1 leading-snug">
                            <span className="font-medium">
                              {row.acres ? <span className="figure">{row.acres}</span> : "Field"}
                            </span>
                            <span className="text-loam-2"> in {row.county}</span>
                            {row.lastCrop ? <span className="block text-[14px] text-muted">{row.lastCrop}</span> : null}
                          </span>
                          <span className="shrink-0 text-[14px] text-muted">{row.away}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  {nearbyMore > 0 ? (
                    <p className="mt-2 text-[14px] text-muted">
                      {nearbyMore} more on the map. Choose one there, or zoom in on the closest.
                    </p>
                  ) : null}
                </fieldset>
              ) : nearbyDone && !notice ? (
                <EmptyState title="No field outlines found here">
                  We could not find mapped fields near {nearbyLabel}. Try a nearby address, or open an example field.
                  <br />
                  <ExamplesLink />
                </EmptyState>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
