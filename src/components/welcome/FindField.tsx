"use client";

// The welcome hero (docs/fable-build-prompt.md section 5.1): copy and search on the left, the map
// on the right. This component owns ALL search state: the address and field-ID flows, the map
// focus, the nearby outlines, what is selected, and every message. The example-field cards below
// the hero are plain server-rendered links and never depend on anything here.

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
  SearchCard,
  showsExampleRows,
  type Busy,
  type NearbyRow,
  type Notice,
  type SearchTab,
} from "@/components/welcome/SearchCard";
import { WelcomeMap } from "@/components/welcome/WelcomeMap";
import {
  coveredCounties,
  fieldCentre,
  inCoverage,
  isCsbField,
  isGeocodeMatch,
  kmToMiles,
  milesAway,
  milesToField,
} from "@/components/welcome/geo";

/** "Find fields near here" looks this far around the searched spot. */
const SEARCH_RADIUS_KM = 4;
const MAX_MATCHES = 5;
const MAX_LISTED_FIELDS = 5;

/** `byId` marks an exact field-ID lookup: the list is then titled "This field", not "Fields near ...". */
type Focus = { lat: number; lon: number; label: string; byId?: true };
type Selection = { kind: "nearby"; csbid: string } | { kind: "demo"; fieldId: string };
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
  const [selection, setSelection] = useState<Selection | null>(null);
  /** The selection (as a key) that Open this field was pressed on, when it has no analysis yet. */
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
    setSelection(null);
    setNotAnalysed(null);
  }

  function focusInput(id: string) {
    document.getElementById(id)?.focus();
  }

  /** Zoom the map to a spot and load the field outlines around it. */
  async function findNearby(point: Focus, request: number) {
    clearResults();
    if (!inCoverage(point.lat, point.lon)) {
      setBusy(null);
      // Drop the old place too: the map returns to the six-county view and the card keeps no stale list.
      setFocus(null);
      setNotice({
        tone: "empty",
        title: "That spot is outside the area we cover",
        body: `For now Exo Crop covers ${coveredCounties()} counties in North Carolina. Try an address there, or open an example field.`,
      });
      return;
    }
    setFocus(point);
    setBusy("nearby");
    const res = await fieldsInBbox(bboxAround(point.lat, point.lon, SEARCH_RADIUS_KM), demoFields);
    if (request !== latest.current) return;
    setBusy(null);
    if (!res.ok) {
      setNotice(failureNotice(res));
      return;
    }
    const fields = res.data.filter(isCsbField);
    setNearby(fields);
    setNearbyMock(res.mock);
    setNearbyDone(true);
    if (fields.length === 1) setSelection({ kind: "nearby", csbid: fields[0].csbid });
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
    if (field.fieldId) goTo(field.fieldId);
    else setNotAnalysed(`nearby:${field.csbid}`);
  }

  // ---- selection -------------------------------------------------------------------------

  const selectedField = selection?.kind === "nearby" ? nearby.find((f) => f.csbid === selection.csbid) ?? null : null;
  const selectedDemo = selection?.kind === "demo" ? demoFields.find((f) => f.id === selection.fieldId) ?? null : null;
  const selectionKey = selection ? `${selection.kind}:${selection.kind === "nearby" ? selection.csbid : selection.fieldId}` : null;

  const summary = useMemo(() => {
    if (selectedDemo) {
      return {
        title: selectedDemo.name,
        detail: [selectedDemo.county, formatAcres(selectedDemo.acres)].filter(Boolean).join(" · "),
        fieldId: selectedDemo.id as string | undefined,
      };
    }
    if (selectedField) {
      const demo = selectedField.fieldId ? demoFields.find((f) => f.id === selectedField.fieldId) : undefined;
      const sample = nearbyMock || selectedField.csbid.startsWith("sample-");
      const detail = [
        selectedField.county,
        formatAcres(selectedField.acres),
        sample ? "Sample outline" : `ID ${selectedField.csbid}`,
      ]
        .filter(Boolean)
        .join(" · ");
      return { title: demo?.name ?? `Field in ${selectedField.county}`, detail, fieldId: selectedField.fieldId };
    }
    return null;
  }, [selectedDemo, selectedField, demoFields, nearbyMock]);

  function openSelected() {
    if (!summary || !selectionKey) return;
    if (summary.fieldId) {
      setNotAnalysed(null);
      goTo(summary.fieldId);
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

  // Until a search runs the card lists the example fields, and the hero grows to hold them on a short
  // screen (no clipping). Once a search has results the height is fixed again: the card body scrolls
  // on its own, so the map and its Open button stay put.
  const examplesListed = showsExampleRows({
    examples: demoFields,
    busy,
    notice,
    matches: currentMatches,
    nearby: listed,
    nearbyDone,
    notAnalysed: showNotAnalysed,
  });

  return (
    <section
      aria-labelledby="welcome-heading"
      className={`grid grid-cols-[45fr_55fr] gap-10 ${
        examplesListed ? "min-h-[clamp(560px,calc(100vh_-_112px),720px)]" : "h-[clamp(560px,calc(100vh_-_112px),720px)]"
      }`}
    >
      {/* Left: who we are, what we do, and the search. */}
      <div className="flex min-h-0 min-w-0 flex-col">
        <h1
          id="welcome-heading"
          className="max-w-[15em] font-display text-[44px] font-semibold leading-[1.06] tracking-[-0.03em] text-loam"
        >
          Choose a better rotation for your field.
        </h1>
        <p className="mt-3 text-[18px] leading-snug text-loam-2">25 years of NASA satellite data, read for one field.</p>
        <p className="mt-3 flex items-center gap-3 font-display text-[17px] font-semibold leading-tight tracking-tight text-loam">
          <span aria-hidden="true" className="h-5 w-1 shrink-0 rounded-full bg-wheat" />
          <span>
            Same field. Same rotation. <span className="text-field-green">Different climate.</span>
          </span>
        </p>

        <SearchCard
          className="mt-6 flex-1"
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
          notAnalysed={showNotAnalysed}
          announce={announce}
          examples={demoFields}
        />
      </div>

      {/* Right: the map, and the one action that follows from choosing a field on it. */}
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <div className={`${CARD_CLASS} relative min-h-0 flex-1 overflow-hidden`}>
          <div className="absolute inset-0">
            <WelcomeMap
              demoFields={demoFields}
              focus={focus}
              nearby={nearby}
              nearbyMock={nearbyMock}
              loading={busy === "nearby"}
              selectedCsbid={selection?.kind === "nearby" ? selection.csbid : null}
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

        <div className={`${CARD_CLASS} flex shrink-0 items-center justify-between gap-4 px-5 py-3.5`}>
          <div aria-live="polite" className="min-w-0 flex-1">
            {showNotAnalysed ? (
              <>
                <p className="flex items-center gap-2 font-medium text-loam">
                  <Icon name="info" className="text-field-green" />
                  Exo Crop has not analysed that field yet
                </p>
                <p className="mt-0.5 text-base leading-snug text-muted">
                  We have full reports for the example fields so far.{" "}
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
                <p className="font-medium text-loam">No field chosen yet</p>
                <p className="text-base text-muted">
                  {focus && nearby.length > 0
                    ? `Choose a field on the map, within ${radiusMiles} mi of ${place}.`
                    : "Pick one of the three fields on the map, or search for an address."}
                </p>
              </>
            )}
          </div>
          <Button disabled={!summary || opening} onClick={openSelected} className="shrink-0">
            {opening ? "Opening…" : "Open this field"}
            {opening ? null : <Icon name="arrowRight" />}
          </Button>
        </div>
      </div>
    </section>
  );
}
