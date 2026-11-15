"use client";

// "Find your field": the landing page's search section (#find). The hero above it owns the page's
// h1; this section has an eyebrow, an h2, one line of lede, then the search card on the left and
// the map on the right. This component owns ALL search state: the address and field-ID flows, the
// map focus, the nearby outlines, what is selected, and every message. The example-field cards
// further down the page are plain server-rendered links and never depend on anything here.
//
// There are no dead ends. Any point on Earth can be analyzed (liveFieldId), so a search that finds
// no USDA field outlines, or whose outline lookup fails, still ends at "Analyze this spot". All
// calls go through shared/routes.ts, which says where each result comes from.

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";

import { Button } from "@/components/shared/Button";
import { CARD_CLASS } from "@/components/shared/Card";
import { Icon } from "@/components/shared/Icon";
import { formatAcres } from "@/components/shared/format";
import { bboxAround } from "@/components/shared/geo/projection";
import { fieldHref } from "@/components/shared/nav";
import {
  fieldById,
  fieldsInBbox,
  geocode,
  type CsbField,
  type DemoFields,
  type GeocodeMatch,
  type RouteFailure,
} from "@/components/shared/routes";
import {
  ADDRESS_INPUT_ID,
  FIELD_ID_INPUT_ID,
  MAX_EXAMPLE_ROWS,
  SearchCard,
  type Busy,
  type ExampleRow,
  type NearbyRow,
  type Notice,
  type SearchTab,
} from "@/components/welcome/SearchCard";
import { WelcomeMap } from "@/components/welcome/WelcomeMap";
import {
  capitalise,
  fieldCentre,
  formatCoords,
  inCoverage,
  isCsbField,
  isGeocodeMatch,
  kmToMiles,
  milesAway,
  milesToField,
  placeLabel,
} from "@/components/welcome/geo";
import { liveFieldId } from "@/lib/fieldId";
import { useLocale, useT } from "@/lib/i18n/client";
import type { TFunction } from "@/lib/i18n/translate";

/** "Find fields near here" looks this far around the searched spot. */
const SEARCH_RADIUS_KM = 4;
const MAX_MATCHES = 5;
const MAX_LISTED_FIELDS = 5;

/** `byId` marks an exact field-ID lookup: the list is then titled "This field", not "Fields near ...". */
type Focus = { lat: number; lon: number; label: string; byId?: true };
/** `spot` is the searched point itself, analysed without any USDA field outline. */
type Selection = { kind: "nearby"; csbid: string } | { kind: "demo"; fieldId: string } | { kind: "spot" };
type Geocoded = { query: string; matches: GeocodeMatch[]; mock: boolean };

function failureNotice(failure: RouteFailure, t: TFunction): Notice {
  switch (failure.reason) {
    case "failed":
      return { tone: "error", title: t("welcome.find.failed"), body: failure.message };
    case "not-found":
      return { tone: "empty", title: t("welcome.find.notFound"), body: failure.message };
    case "offline":
      return { tone: "empty", title: t("welcome.find.offline"), body: failure.message };
    default:
      return { tone: "empty", title: t("welcome.find.unavailable"), body: failure.message };
  }
}

// The three ways a search for field outlines can come back without any: each one still offers
// "Analyze this spot" (the point itself), because NASA data exists for every place on Earth.
const noOutlines = (t: TFunction): Notice => ({
  tone: "empty",
  title: t("welcome.find.noOutlines.title"),
  body: t("welcome.find.noOutlines.body"),
  action: "analyse-spot",
});
const noSampleOutlines = (t: TFunction): Notice => ({
  tone: "empty",
  title: t("welcome.find.noSampleOutlines.title"),
  body: t("welcome.find.noSampleOutlines.body"),
  action: "analyse-spot",
});
const outlinesUnreadable = (t: TFunction): Notice => ({
  tone: "empty",
  title: t("welcome.find.outlinesUnreadable.title"),
  body: t("welcome.find.outlinesUnreadable.body"),
  action: "analyse-spot",
});

function lookupFailedNotice(failure: RouteFailure, t: TFunction): Notice {
  if (failure.reason === "offline") {
    return { tone: "empty", title: t("welcome.find.offline"), body: t("welcome.find.offlineBody") };
  }
  return {
    tone: "empty",
    title: t("welcome.find.lookupFailed.title"),
    body: t("welcome.find.lookupFailed.body"),
    action: "analyse-spot",
  };
}

/** Give up on the "Getting your location" line after this long: the browser's own timeout only starts once the prompt is answered. */
const LOCATE_GIVE_UP_MS = 15_000;
const unreadable = (t: TFunction): Notice => ({
  tone: "error",
  title: t("welcome.find.unreadable.title"),
  body: t("welcome.find.unreadable.body"),
});

function lastCrop(field: CsbField, t: TFunction): string | null {
  const latest = [...(field.cropHistory ?? [])].sort((a, b) => b.year - a.year)[0];
  return latest ? `${latest.year}: ${latest.crop.replace("/", t("welcome.find.cropThen")).toLowerCase()}` : null;
}

function geolocationMessage(error: GeolocationPositionError, t: TFunction): string {
  if (error.code === error.PERMISSION_DENIED) {
    return t("welcome.find.locate.denied");
  }
  if (error.code === error.TIMEOUT) {
    return t("welcome.find.locate.tooLong");
  }
  return t("welcome.find.locate.unknown");
}

// ---- example fields ----------------------------------------------------------------------

/** Optional keys the index may carry for a frozen field. Read defensively: only non-empty strings count. */
type DemoExtras = { region?: string; country?: string; admin?: string; currentCrop?: string };

function extrasOf(field: object): DemoExtras {
  const raw = field as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === "string" && value.trim() !== "" ? value : undefined);
  return { region: text(raw.region), country: text(raw.country), admin: text(raw.admin), currentCrop: text(raw.currentCrop) };
}

function exampleRow(field: DemoFields[number]): ExampleRow {
  const extras = extrasOf(field);
  // "Union County, NC" already names the state: placeLabel cannot tell that "NC" and "North Carolina"
  // are the same place, so the state's full name is left out when the county ends in a state code.
  const countyHasState = /,\s*[A-Z]{2}$/.test(field.county ?? "");
  const place = placeLabel([field.county, countyHasState ? undefined : extras.admin, extras.country]);
  return { id: field.id, county: field.county, rotationLabel: field.rotationLabel, acres: field.acres, place: place || undefined };
}

/**
 * The few examples listed in the card. There may be dozens of frozen fields, so take them in turns
 * from each region (the first of each place, then the second of each, ...): a short list still
 * shows more than one kind of place.
 */
function pickExamples(fields: DemoFields): ExampleRow[] {
  const groups = new Map<string, DemoFields[number][]>();
  for (const field of fields) {
    const key = extrasOf(field).region ?? "other";
    const group = groups.get(key);
    if (group) group.push(field);
    else groups.set(key, [field]);
  }
  const lists = [...groups.values()];
  const rows: ExampleRow[] = [];
  for (let turn = 0; rows.length < MAX_EXAMPLE_ROWS && lists.some((list) => turn < list.length); turn++) {
    for (const list of lists) {
      if (turn < list.length && rows.length < MAX_EXAMPLE_ROWS) rows.push(exampleRow(list[turn]));
    }
  }
  return rows;
}

// ---- component ---------------------------------------------------------------------------

type Summary = {
  title: string;
  detail: string;
  /** The field id the button opens (frozen slug or live id); null only when no position can be read. */
  openId: string | null;
  actionLabel: string;
};

export function FindField({ demoFields }: { demoFields: DemoFields }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [opening, startOpening] = useTransition();

  const [tab, setTab] = useState<SearchTab>("address");
  const [busy, setBusy] = useState<Busy>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const [query, setQuery] = useState("");
  const [geocoded, setGeocoded] = useState<Geocoded | null>(null);
  const [matchIdx, setMatchIdx] = useState(0);
  const [idValue, setIdValue] = useState("");
  const [idError, setIdError] = useState<string | null>(null);

  const [focus, setFocus] = useState<Focus | null>(null);
  const [nearby, setNearby] = useState<CsbField[]>([]);
  const [nearbyMock, setNearbyMock] = useState(false);
  const [nearbyDone, setNearbyDone] = useState(false);
  const [nearbyFailed, setNearbyFailed] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  /** The selection (as a key) that Open was pressed on when no position could be read from it: the one case that cannot be opened. */
  const [notAnalysed, setNotAnalysed] = useState<string | null>(null);

  /** Only the latest request may write results: older answers arrive late and are dropped. */
  const latest = useRef(0);

  // ---- helpers ---------------------------------------------------------------------------

  function goTo(fieldId: string) {
    startOpening(() => router.push(fieldHref(fieldId, { fromWelcome: true })));
  }

  function clearResults() {
    setNotice(null);
    setNearby([]);
    setNearbyMock(false);
    setNearbyDone(false);
    setNearbyFailed(false);
    setSelection(null);
    setNotAnalysed(null);
  }

  function focusInput(id: string) {
    document.getElementById(id)?.focus();
  }

  /**
   * Zoom the map to a spot and load the USDA field outlines around it. Any spot is kept: when the
   * lookup finds no outlines (or fails, or the point is outside the US) the point itself becomes
   * the thing to open, as "This spot".
   */
  async function findNearby(point: Focus, request: number) {
    clearResults();
    if (liveFieldId(point.lat, point.lon) === null) {
      setBusy(null);
      setFocus(null);
      setNotice({
        tone: "empty",
        title: t("welcome.find.noPosition.title"),
        body: t("welcome.find.noPosition.body"),
      });
      return;
    }
    setFocus(point);
    setBusy("nearby");
    const res = await fieldsInBbox(bboxAround(point.lat, point.lon, SEARCH_RADIUS_KM), demoFields);
    if (request !== latest.current) return;
    setBusy(null);
    setNearbyDone(true);
    if (!res.ok) {
      setNearbyFailed(true);
      setNotice(lookupFailedNotice(res, t));
      if (res.reason !== "offline") setSelection({ kind: "spot" });
      return;
    }
    const fields = res.data.filter(isCsbField);
    setNearby(fields);
    setNearbyMock(res.mock);
    if (fields.length > 0) {
      if (fields.length === 1) setSelection({ kind: "nearby", csbid: fields[0].csbid });
      return;
    }
    // Nothing to pick from: the spot itself is the choice.
    if (res.data.length > 0) setNearbyFailed(true);
    setNotice(res.data.length > 0 ? outlinesUnreadable(t) : res.mock ? noSampleOutlines(t) : noOutlines(t));
    setSelection({ kind: "spot" });
  }

  // ---- address ---------------------------------------------------------------------------

  async function submitAddress() {
    const text = query.trim();
    if (text.length < 3) {
      clearResults();
      setNotice({ tone: "empty", title: t("welcome.find.typeAddress.title"), body: t("welcome.find.typeAddress.body") });
      focusInput(ADDRESS_INPUT_ID);
      return;
    }
    const request = ++latest.current;

    // The list for this exact text is already on screen: search around the chosen match.
    if (geocoded && geocoded.query === text && geocoded.matches[matchIdx]) {
      const m = geocoded.matches[matchIdx];
      await findNearby({ lat: m.lat, lon: m.lon, label: m.label }, request);
      return;
    }

    clearResults();
    setBusy("geocode");
    const res = await geocode(text, demoFields);
    if (request !== latest.current) return;
    if (!res.ok) {
      setBusy(null);
      setGeocoded(null);
      setNotice(failureNotice(res, t));
      return;
    }
    const matches = res.data.filter(isGeocodeMatch).slice(0, MAX_MATCHES);
    if (matches.length === 0) {
      setBusy(null);
      setGeocoded(null);
      setNotice(res.data.length > 0 ? unreadable(t) : failureNotice({ ok: false, reason: "not-found", message: t("welcome.find.addressNotFound") }, t));
      return;
    }
    setGeocoded({ query: text, matches, mock: res.mock });
    setMatchIdx(0);
    // One click does the whole job: the first match is preselected and searched straight away.
    await findNearby({ lat: matches[0].lat, lon: matches[0].lon, label: matches[0].label }, request);
  }

  /** Choosing another match searches around it straight away: no second press needed. */
  function chooseMatch(index: number) {
    setMatchIdx(index);
    const m = geocoded?.matches[index];
    if (!m) return;
    const request = ++latest.current;
    void findNearby({ lat: m.lat, lon: m.lon, label: m.label }, request);
  }

  function useMyLocation() {
    clearResults();
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setNotice({
        tone: "empty",
        title: t("welcome.find.locate.unavailable.title"),
        body: t("welcome.find.locate.unavailable.body"),
      });
      return;
    }
    const request = ++latest.current;
    setBusy("locate");
    // A permission prompt that is never answered would keep "Getting your location" up for good.
    // If the browser has not called back by then, say so; a late answer is still used.
    const giveUp = window.setTimeout(() => {
      if (request !== latest.current) return;
      setBusy(null);
      setNotice({ tone: "empty", title: t("welcome.find.locate.failed"), body: t("welcome.find.locate.tooLong") });
    }, LOCATE_GIVE_UP_MS);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        window.clearTimeout(giveUp);
        if (request !== latest.current) return;
        setGeocoded(null);
        void findNearby({ lat: position.coords.latitude, lon: position.coords.longitude, label: t("welcome.find.yourLocation") }, request);
      },
      (error) => {
        window.clearTimeout(giveUp);
        if (request !== latest.current) return;
        setBusy(null);
        setNotice({ tone: "empty", title: t("welcome.find.locate.failed"), body: geolocationMessage(error, t) });
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 60_000 },
    );
  }

  // ---- field id --------------------------------------------------------------------------

  async function submitFieldId() {
    const digits = idValue.replace(/[\s-]/g, "");
    if (!/^\d{15}$/.test(digits)) {
      clearResults();
      setIdError(
        digits.length === 0
          ? t("welcome.find.id.empty")
          : /^\d+$/.test(digits)
            ? t("welcome.find.id.length", { count: digits.length })
            : t("welcome.find.id.digits"),
      );
      focusInput(FIELD_ID_INPUT_ID);
      return;
    }
    setIdError(null);
    clearResults();
    const request = ++latest.current;
    setBusy("field-id");
    const res = await fieldById(digits);
    if (request !== latest.current) return;
    setBusy(null);
    if (!res.ok) {
      setNotice(failureNotice(res, t));
      return;
    }
    if (!isCsbField(res.data)) {
      setNotice(unreadable(t));
      return;
    }
    const field = res.data;
    const centre = fieldCentre(field);
    setFocus({ ...centre, label: t("welcome.find.fieldLabel", { id: field.csbid }), byId: true });
    setNearby([field]);
    setNearbyMock(res.mock);
    setNearbyDone(true);
    setSelection({ kind: "nearby", csbid: field.csbid });
    // A field with no frozen analysis is analysed live, at its middle.
    const openId = field.fieldId ?? liveFieldId(centre.lat, centre.lon);
    if (openId) goTo(openId);
    else setNotAnalysed(`nearby:${field.csbid}`);
  }

  // ---- selection -------------------------------------------------------------------------

  const selectedField = selection?.kind === "nearby" ? nearby.find((f) => f.csbid === selection.csbid) ?? null : null;
  const selectedDemo = selection?.kind === "demo" ? demoFields.find((f) => f.id === selection.fieldId) ?? null : null;
  const selectionKey = !selection ? null : selection.kind === "spot" ? "spot" : `${selection.kind}:${selection.kind === "nearby" ? selection.csbid : selection.fieldId}`;
  const spotId = focus ? liveFieldId(focus.lat, focus.lon) : null;

  let summary: Summary | null = null;
  if (selectedDemo) {
    summary = {
      title: selectedDemo.name,
      detail: [selectedDemo.county, formatAcres(selectedDemo.acres, locale)].filter(Boolean).join(" · "),
      openId: selectedDemo.id,
      actionLabel: t("welcome.find.openField"),
    };
  } else if (selectedField) {
    const demo = selectedField.fieldId ? demoFields.find((f) => f.id === selectedField.fieldId) : undefined;
    const sampleOutline = nearbyMock || selectedField.csbid.startsWith("sample-");
    const centre = fieldCentre(selectedField);
    summary = {
      title: demo?.name ?? (selectedField.county ? t("welcome.find.fieldIn", { county: selectedField.county }) : t("welcome.find.field")),
      detail: [selectedField.county, formatAcres(selectedField.acres, locale), sampleOutline ? t("welcome.find.sampleOutline") : `ID ${selectedField.csbid}`]
        .filter(Boolean)
        .join(" · "),
      // A field with a frozen analysis opens that; any other is analysed live at its middle.
      openId: selectedField.fieldId ?? liveFieldId(centre.lat, centre.lon),
      actionLabel: t("welcome.find.openField"),
    };
  } else if (selection?.kind === "spot" && focus) {
    summary = {
      title: t("welcome.find.thisSpot"),
      detail: `${capitalise(focus.label)} · ${formatCoords(focus.lat, focus.lon, t)}`,
      openId: spotId,
      actionLabel: t("welcome.find.analyseSpot"),
    };
  }

  function openSelected() {
    // While the page is opening the button stays focusable (aria-disabled, not disabled), so a second press is ignored here.
    if (opening || !summary || !selectionKey) return;
    if (summary.openId) {
      setNotAnalysed(null);
      goTo(summary.openId);
    } else {
      setNotAnalysed(selectionKey);
    }
  }

  // ---- derived view data -----------------------------------------------------------------

  const rows = useMemo(() => {
    if (!focus) return [];
    return nearby
      .map((field) => ({ field, miles: milesToField(focus.lat, focus.lon, field) }))
      .sort((a, b) => a.miles - b.miles);
  }, [focus, nearby]);

  const listed: NearbyRow[] = rows.slice(0, MAX_LISTED_FIELDS).map(({ field, miles }) => ({
    csbid: field.csbid,
    acres: formatAcres(field.acres, locale),
    county: field.county,
    away: milesAway(miles, t),
    lastCrop: lastCrop(field, t),
  }));

  const examples = useMemo(() => pickExamples(demoFields), [demoFields]);
  const examplesOnMap = demoFields.some((f) => inCoverage(f.lat, f.lon));

  const currentMatches = geocoded && geocoded.query === query.trim() ? geocoded.matches : null;
  const sample = Boolean((currentMatches && geocoded?.mock) || (nearbyDone && nearbyMock));
  const showNotAnalysed = notAnalysed !== null && notAnalysed === selectionKey;
  const radiusMiles = kmToMiles(SEARCH_RADIUS_KM).toFixed(1);
  // The sample geocoder words its labels "Near ...": drop that so "Fields near ..." does not repeat it.
  const place = focus ? focus.label.replace(/^near\s+/i, "") : null;
  const nearbyHeading = focus?.byId ? t("welcome.find.thisField") : place ? t("welcome.find.fieldsNear", { place }) : null;

  // One sentence for screen readers, set once per finished search (empty while busy or on a notice,
  // which the card announces itself). It is derived from state that does not change while typing.
  let announce = "";
  if (!busy && !notice && focus && nearbyDone) {
    const parts: string[] = [];
    if (!focus.byId && geocoded && geocoded.matches.length > 1) {
      parts.push(t("welcome.find.announce.matches", { count: geocoded.matches.length }));
    }
    if (focus.byId) parts.push(t("welcome.find.announce.found"));
    else if (nearby.length === 0) parts.push(t("welcome.find.announce.none", { place: place ?? "" }));
    else
      parts.push(
        t(nearby.length === 1 ? "welcome.find.announce.one" : "welcome.find.announce.other", {
          count: nearby.length,
          place: place ?? "",
        }),
      );
    announce = parts.join(". ");
  }

  // The two columns share one row that is as tall as the search card's content (so there is never
  // an empty band under the example list), but never under 600 px and never over 680 px. Past the
  // top the card body scrolls on its own, so the map and its action button stay put whatever the
  // search returns. `minmax(0,1fr)` is what lets the row be clamped like that.
  return (
    <section id="find" aria-labelledby="find-heading" className="scroll-mt-20 py-14 md:py-20">
      <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10">
        <p className="text-[14px] font-medium text-teal">{t("welcome.find.eyebrow")}</p>
        <h2 id="find-heading" className="mt-3 font-display text-[clamp(1.75rem,1.15rem+2.5vw,2.5rem)] font-semibold leading-[1.06] tracking-[-0.03em] text-loam">
          {t("welcome.find.heading")}
        </h2>
        <p className="mt-4 max-w-[40em] text-[18px] leading-snug text-loam-2">
          {t("welcome.find.lede")}
        </p>

        <div className="mt-8 grid grid-cols-1 gap-6 md:mt-10 lg:max-h-[680px] lg:min-h-[600px] lg:grid-cols-[45fr_55fr] lg:grid-rows-[minmax(0,1fr)] lg:gap-10">
          {/* Left: the search. */}
          <div className="flex min-h-0 min-w-0 flex-col">
            <SearchCard
              className="flex-1"
              tab={tab}
              onTab={setTab}
              busy={busy}
              query={query}
              onQuery={setQuery}
              matches={currentMatches}
              matchIdx={matchIdx}
              onMatchIdx={chooseMatch}
              onSubmitAddress={() => void submitAddress()}
              onUseLocation={useMyLocation}
              idValue={idValue}
              onIdValue={(value) => {
                setIdValue(value);
                if (idError) setIdError(null);
              }}
              idError={idError}
              onSubmitId={() => void submitFieldId()}
              sample={sample}
              notice={notice}
              nearbyLabel={place}
              nearbyHeading={nearbyHeading}
              nearby={listed}
              nearbyMore={Math.max(0, rows.length - listed.length)}
              nearbyDone={nearbyDone}
              selectedCsbid={selection?.kind === "nearby" ? selection.csbid : null}
              onPickNearby={(csbid) => {
                setNotAnalysed(null);
                setSelection({ kind: "nearby", csbid });
              }}
              onAnalyseSpot={spotId && focus && !focus.byId ? () => goTo(spotId) : undefined}
              notAnalysed={showNotAnalysed}
              announce={announce}
              examples={examples}
            />
          </div>

          {/* Right: the map, and the one action that follows from choosing something on it. */}
          <div className="flex min-h-0 min-w-0 flex-col gap-3">
            <div className={`${CARD_CLASS} relative h-[min(75svh,540px)] min-h-[360px] overflow-hidden lg:h-auto lg:min-h-0 lg:flex-1`}>
              <div className="absolute inset-0">
                <WelcomeMap
                  demoFields={demoFields}
                  focus={focus}
                  nearby={nearby}
                  nearbyMock={nearbyMock}
                  loading={busy === "nearby"}
                  nearbyFailed={nearbyFailed}
                  selectedCsbid={selection?.kind === "nearby" ? selection.csbid : null}
                  selectedDemoId={selection?.kind === "demo" ? selection.fieldId : undefined}
                  onSelect={(csbid) => {
                    setNotAnalysed(null);
                    setSelection(csbid ? { kind: "nearby", csbid } : null);
                  }}
                  onSelectDemo={(fieldId) => {
                    setNotAnalysed(null);
                    setSelection({ kind: "demo", fieldId });
                  }}
                />
              </div>
            </div>

            <div className={`${CARD_CLASS} flex shrink-0 flex-col items-stretch justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-4 sm:px-5`}>
              <div aria-live="polite" className="min-w-0 flex-1">
                {showNotAnalysed ? (
                  <>
                    <p className="flex items-center gap-2 font-medium text-loam">
                      <Icon name="info" className="text-teal" />
                      {t("welcome.find.cannotOpen")}
                    </p>
                    <p className="mt-0.5 text-base leading-snug text-muted">
                      {t("welcome.find.cannotOpenBody")}{" "}
                      <a href="#examples" className="font-medium">
                        {t("welcome.find.openExample")}
                      </a>
                    </p>
                  </>
                ) : summary ? (
                  <>
                    <p className="truncate font-medium text-loam">{summary.title}</p>
                    <p className="truncate text-base text-muted">{summary.detail}</p>
                  </>
                ) : (
                  <>
                    <p className="font-medium text-loam">{t("welcome.find.nothing")}</p>
                    <p className="text-base text-muted">
                      {focus && nearby.length > 0
                        ? t("welcome.find.chooseNear", { radius: radiusMiles, place: place ?? "" })
                        : examplesOnMap
                          ? t("welcome.find.pickExample")
                          : t("welcome.find.searchOrExample")}
                    </p>
                  </>
                )}
              </div>
              <Button disabled={!summary} aria-disabled={opening || undefined} onClick={openSelected} className="shrink-0">
                {opening ? t("welcome.find.opening") : (summary?.actionLabel ?? t("welcome.find.openField"))}
                {opening ? null : <Icon name="arrowRight" />}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
