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

/** "Find fields near here" looks this far around the searched spot. */
const SEARCH_RADIUS_KM = 4;
const MAX_MATCHES = 5;
const MAX_LISTED_FIELDS = 5;

/** `byId` marks an exact field-ID lookup: the list is then titled "This field", not "Fields near ...". */
type Focus = { lat: number; lon: number; label: string; byId?: true };
/** `spot` is the searched point itself, analysed without any USDA field outline. */
type Selection = { kind: "nearby"; csbid: string } | { kind: "demo"; fieldId: string } | { kind: "spot" };
type Geocoded = { query: string; matches: GeocodeMatch[]; mock: boolean };

function failureNotice(failure: RouteFailure): Notice {
  switch (failure.reason) {
    case "failed":
      return { tone: "error", title: "The search did not finish", body: failure.message };
    case "not-found":
      return { tone: "empty", title: "No match found", body: failure.message };
    case "offline":
      return { tone: "empty", title: "You are offline", body: failure.message };
    default:
      return { tone: "empty", title: "Search is not available yet", body: failure.message };
  }
}

// The three ways a search for field outlines can come back without any: each one still offers
// "Analyze this spot" (the point itself), because NASA data exists for every place on Earth.
const NO_OUTLINES: Notice = {
  tone: "empty",
  title: "No USDA field outlines here",
  body: "Exo Crop can still read NASA data for this point; outside the US there is no crop history.",
  action: "analyse-spot",
};
const NO_SAMPLE_OUTLINES: Notice = {
  tone: "empty",
  title: "No sample outlines here",
  body: "Field search is not connected yet, so this is a sample result. Exo Crop can still read NASA data for this point.",
  action: "analyse-spot",
};
const OUTLINES_UNREADABLE: Notice = {
  tone: "empty",
  title: "Field outlines could not be read",
  body: "The lookup answered, but not in a form we can draw. Exo Crop can still read NASA data for this point; crop history may be missing.",
  action: "analyse-spot",
};

function lookupFailedNotice(failure: RouteFailure): Notice {
  if (failure.reason === "offline") {
    return { tone: "empty", title: "You are offline", body: "Live analysis needs internet. The example fields work without it." };
  }
  return {
    tone: "empty",
    title: "Field outlines did not load",
    body: "The USDA field lookup did not answer. Exo Crop can still read NASA data for this point; crop history may be missing.",
    action: "analyse-spot",
  };
}

/** Give up on the "Getting your location" line after this long: the browser's own timeout only starts once the prompt is answered. */
const LOCATE_GIVE_UP_MS = 15_000;
const LOCATE_TOOK_TOO_LONG = "Finding your location took too long. Try again, or type an address instead.";

const UNREADABLE: Notice = {
  tone: "error",
  title: "We could not read that answer",
  body: "The search answered, but not in a form we can draw. Try again, or open an example field below.",
};

function lastCrop(field: CsbField): string | null {
  const latest = [...(field.cropHistory ?? [])].sort((a, b) => b.year - a.year)[0];
  return latest ? `${latest.year}: ${latest.crop.replace("/", ", then ").toLowerCase()}` : null;
}

function geolocationMessage(error: GeolocationPositionError): string {
  if (error.code === error.PERMISSION_DENIED) {
    return "Your browser blocked access to your location. You can allow it in the address bar, or type an address instead.";
  }
  if (error.code === error.TIMEOUT) {
    return LOCATE_TOOK_TOO_LONG;
  }
  return "Your device could not work out where you are. Type an address instead, or open an example field.";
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
        title: "That place has no usable position",
        body: "The search found it, but without a latitude and longitude we can read. Try another address, or open an example field.",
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
      setNotice(lookupFailedNotice(res));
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
    setNotice(res.data.length > 0 ? OUTLINES_UNREADABLE : res.mock ? NO_SAMPLE_OUTLINES : NO_OUTLINES);
    setSelection({ kind: "spot" });
  }

  // ---- address ---------------------------------------------------------------------------

  async function submitAddress() {
    const text = query.trim();
    if (text.length < 3) {
      clearResults();
      setNotice({ tone: "empty", title: "Type an address first", body: "A street and town is enough, for example the road your field is on." });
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
      setNotice(failureNotice(res));
      return;
    }
    const matches = res.data.filter(isGeocodeMatch).slice(0, MAX_MATCHES);
    if (matches.length === 0) {
      setBusy(null);
      setGeocoded(null);
      setNotice(res.data.length > 0 ? UNREADABLE : failureNotice({ ok: false, reason: "not-found", message: "We could not find that address. Check the spelling, or open an example field below." }));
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
        title: "Location is not available",
        body: "This browser cannot share your location. Type an address instead, or open an example field.",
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
      setNotice({ tone: "empty", title: "We could not get your location", body: LOCATE_TOOK_TOO_LONG });
    }, LOCATE_GIVE_UP_MS);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        window.clearTimeout(giveUp);
        if (request !== latest.current) return;
        setGeocoded(null);
        void findNearby({ lat: position.coords.latitude, lon: position.coords.longitude, label: "your location" }, request);
      },
      (error) => {
        window.clearTimeout(giveUp);
        if (request !== latest.current) return;
        setBusy(null);
        setNotice({ tone: "empty", title: "We could not get your location", body: geolocationMessage(error) });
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
          ? "Enter the 15-digit field ID."
          : /^\d+$/.test(digits)
            ? `A USDA field ID has 15 digits. You entered ${digits.length}.`
            : "A USDA field ID uses digits only.",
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
      setNotice(failureNotice(res));
      return;
    }
    if (!isCsbField(res.data)) {
      setNotice(UNREADABLE);
      return;
    }
    const field = res.data;
    const centre = fieldCentre(field);
    setFocus({ ...centre, label: `field ${field.csbid}`, byId: true });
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
      detail: [selectedDemo.county, formatAcres(selectedDemo.acres)].filter(Boolean).join(" · "),
      openId: selectedDemo.id,
      actionLabel: "Open this field",
    };
  } else if (selectedField) {
    const demo = selectedField.fieldId ? demoFields.find((f) => f.id === selectedField.fieldId) : undefined;
    const sampleOutline = nearbyMock || selectedField.csbid.startsWith("sample-");
    const centre = fieldCentre(selectedField);
    summary = {
      title: demo?.name ?? (selectedField.county ? `Field in ${selectedField.county}` : "Field"),
      detail: [selectedField.county, formatAcres(selectedField.acres), sampleOutline ? "Sample outline" : `ID ${selectedField.csbid}`]
        .filter(Boolean)
        .join(" · "),
      // A field with a frozen analysis opens that; any other is analysed live at its middle.
      openId: selectedField.fieldId ?? liveFieldId(centre.lat, centre.lon),
      actionLabel: "Open this field",
    };
  } else if (selection?.kind === "spot" && focus) {
    summary = {
      title: "This spot",
      detail: `${capitalise(focus.label)} · ${formatCoords(focus.lat, focus.lon)}`,
      openId: spotId,
      actionLabel: "Analyze this spot",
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
    acres: formatAcres(field.acres),
    county: field.county,
    away: milesAway(miles),
    lastCrop: lastCrop(field),
  }));

  const examples = useMemo(() => pickExamples(demoFields), [demoFields]);
  const examplesOnMap = demoFields.some((f) => inCoverage(f.lat, f.lon));

  const currentMatches = geocoded && geocoded.query === query.trim() ? geocoded.matches : null;
  const sample = Boolean((currentMatches && geocoded?.mock) || (nearbyDone && nearbyMock));
  const showNotAnalysed = notAnalysed !== null && notAnalysed === selectionKey;
  const radiusMiles = kmToMiles(SEARCH_RADIUS_KM).toFixed(1);
  // The sample geocoder words its labels "Near ...": drop that so "Fields near ..." does not repeat it.
  const place = focus ? focus.label.replace(/^near\s+/i, "") : null;
  const nearbyHeading = focus?.byId ? "This field" : place ? `Fields near ${place}` : null;

  // One sentence for screen readers, set once per finished search (empty while busy or on a notice,
  // which the card announces itself). It is derived from state that does not change while typing.
  let announce = "";
  if (!busy && !notice && focus && nearbyDone) {
    const parts: string[] = [];
    if (!focus.byId && geocoded && geocoded.matches.length > 1) {
      parts.push(`${geocoded.matches.length} address matches found`);
    }
    if (focus.byId) parts.push("Field found");
    else if (nearby.length === 0) parts.push(`No fields found near ${place}`);
    else parts.push(`${nearby.length} ${nearby.length === 1 ? "field" : "fields"} found near ${place}`);
    announce = parts.join(". ");
  }

  // The two columns share one row that is as tall as the search card's content (so there is never
  // an empty band under the example list), but never under 600 px and never over 680 px. Past the
  // top the card body scrolls on its own, so the map and its action button stay put whatever the
  // search returns. `minmax(0,1fr)` is what lets the row be clamped like that.
  return (
    <section id="find" aria-labelledby="find-heading" className="scroll-mt-20 py-14 md:py-20">
      <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10">
        <p className="text-[14px] font-medium text-teal">Find your field</p>
        <h2 id="find-heading" className="mt-3 font-display text-[clamp(1.75rem,1.15rem+2.5vw,2.5rem)] font-semibold leading-[1.06] tracking-[-0.03em] text-loam">
          Start with your own field.
        </h2>
        <p className="mt-4 max-w-[40em] text-[18px] leading-snug text-loam-2">
          Search by address, by 15-digit USDA field ID, or by your location. Anywhere else, pick a spot on the globe.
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
                      We could not open that field
                    </p>
                    <p className="mt-0.5 text-base leading-snug text-muted">
                      Its position could not be read.{" "}
                      <a href="#examples" className="font-medium">
                        Open an example field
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
                    <p className="font-medium text-loam">Nothing chosen yet</p>
                    <p className="text-base text-muted">
                      {focus && nearby.length > 0
                        ? `Choose a field on the map, within ${radiusMiles} mi of ${place}.`
                        : examplesOnMap
                          ? "Pick an example field on the map, or search for a place."
                          : "Search for a place, or open an example field."}
                    </p>
                  </>
                )}
              </div>
              <Button disabled={!summary} aria-disabled={opening || undefined} onClick={openSelected} className="shrink-0">
                {opening ? "Opening…" : (summary?.actionLabel ?? "Open this field")}
                {opening ? null : <Icon name="arrowRight" />}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
