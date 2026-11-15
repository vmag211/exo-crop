"use client";

import { useCallback, useId, useMemo, useState, type KeyboardEvent, type MouseEvent } from "react";

import { Button } from "@/components/shared/Button";
import { bboxAround, SIX_COUNTY_BBOX } from "@/components/shared/geo/projection";
import { Icon } from "@/components/shared/Icon";
import type { CsbField, DemoFields } from "@/components/shared/routes";
import { EmptyState, LoadingState } from "@/components/shared/States";
import { BaseLayer, CountyLabels } from "@/components/welcome/map/BaseLayer";
import { inCoverage } from "@/components/welcome/geo";
import { FallbackBase } from "@/components/welcome/map/FallbackBase";
import { MapNote, MapTag, ScaleBar } from "@/components/welcome/map/Furniture";
import { useFrameSize, useGlidingView, type ViewTarget } from "@/components/welcome/map/hooks";
import { DemoMarkers, FocusMarker, placeDemoMarkers } from "@/components/welcome/map/Markers";
import { OutlineCard, OutlineLayer, SelectedLabel } from "@/components/welcome/map/Outlines";
import { buildOutlines, describeField, sampleInfo, shapesFor } from "@/components/welcome/map/nearby";
import { projectionFor, scaleBar, type Rect, type Size } from "@/components/welcome/map/view";
import { useLocale, useT } from "@/lib/i18n/client";

/**
 * The welcome-page map (right column): the six counties from bundled outlines, no online tiles.
 * Anywhere else on Earth there are no county shapes to draw, so a search there gets a quiet
 * fallback instead: the cream frame with a faint 1 km grid, the scale bar, the search point and
 * any outlines the field lookup found.
 * Controlled by its parent (welcome/FindField.tsx), which owns the search state.
 */
export type WelcomeMapProps = {
  /** The example fields: always drawn as labelled points; clicking one selects it. */
  demoFields: DemoFields;
  /** Where the last search landed; the map zooms to about 4 km around it. Null = six-county view. */
  focus: { lat: number; lon: number; label: string } | null;
  /** Field outlines near `focus` (from fieldsInBbox). */
  nearby: readonly CsbField[];
  /** True when `nearby` is sample data: the map must say "Sample outlines". */
  nearbyMock: boolean;
  /** True while nearby outlines are loading. */
  loading: boolean;
  /** True when the outline lookup failed (as opposed to finding none): the map says so instead of "none found". */
  nearbyFailed?: boolean;
  /** csbid of the selected nearby field, or null. */
  selectedCsbid: string | null;
  onSelect: (csbid: string | null) => void;
  /** The example field that is chosen, if any: its point stays filled and is announced as pressed. */
  selectedDemoId?: string;
  /** Called when an example-field point is clicked. */
  onSelectDemo: (fieldId: string) => void;
};

/** What the map is sized as before the browser has measured it (server render and first paint). */
const FALLBACK_SIZE: Size = { w: 820, h: 560 };
const GLIDE_MS = 400;
/** The zoomed view is a window about 4 km across: 2 km each way from the search point. */
const ZOOM_RADIUS_KM = 2;

const TIGER_URL = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/1";
const CSB_URL = "https://www.nass.usda.gov/Research_and_Science/Crop-Sequence-Boundaries/index.php";

const CAPTION_LINK = "text-muted! underline decoration-line underline-offset-[3px] hover:text-teal!";

export function WelcomeMap({
  demoFields,
  focus,
  nearby,
  nearbyMock,
  loading,
  nearbyFailed = false,
  selectedCsbid,
  selectedDemoId,
  onSelect,
  onSelectDemo,
}: WelcomeMapProps) {
  const t = useT();
  const locale = useLocale();
  // ids must be plain: they go inside url(#...) references.
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [frameRef, size] = useFrameSize<HTMLDivElement>(FALLBACK_SIZE);

  // --- Which view: the six counties, or the window around the search ----------------------------
  const focusLat = focus?.lat;
  const focusLon = focus?.lon;
  const focusKey = focus ? `${focus.lat},${focus.lon},${focus.label}` : null;
  /** The search the grower stepped back from; a new search (loading starts) clears it. */
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const [wasLoading, setWasLoading] = useState(loading);
  if (loading !== wasLoading) {
    setWasLoading(loading);
    if (loading) setDismissedKey(null);
  }
  const zoomed = focusKey !== null && focusKey !== dismissedKey;
  /** Zoomed on a place the bundled county map does not reach: draw the plain grid instead of counties. */
  const beyondCounties = zoomed && focusLat !== undefined && focusLon !== undefined && !inCoverage(focusLat, focusLon);

  const target = useMemo<ViewTarget>(
    () =>
      zoomed && focusLat !== undefined && focusLon !== undefined
        ? { key: `focus:${focusLat},${focusLon}`, bbox: bboxAround(focusLat, focusLon, ZOOM_RADIUS_KM), padding: 12 }
        : { key: "six-counties", bbox: SIX_COUNTY_BBOX, padding: 28 },
    [zoomed, focusLat, focusLon],
  );
  const { view, moving } = useGlidingView(target, size, GLIDE_MS);
  const { lon: viewLon, lat: viewLat, scale: viewScale } = view;
  const projection = useMemo(() => projectionFor({ lon: viewLon, lat: viewLat, scale: viewScale }, size), [viewLon, viewLat, viewScale, size]);

  // --- The nearby outlines (drawn once the map has settled on the search) -----------------------
  const near = useMemo(() => (focusLat !== undefined && focusLon !== undefined ? { lat: focusLat, lon: focusLon } : null), [focusLat, focusLon]);
  const outlines = useMemo(() => buildOutlines(nearby, near), [nearby, near]);
  const showOutlines = zoomed && !moving;
  // Sample outlines never carry a size of their own: it comes from the matching example field, or is left out.
  const shapes = useMemo(
    () => (showOutlines ? shapesFor(outlines, projection, nearbyMock ? demoFields : null, t, locale) : []),
    [showOutlines, outlines, projection, nearbyMock, demoFields, t, locale],
  );

  const [hoverId, setHoverId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [rovingId, setRovingId] = useState<string | null>(null);
  // Hover and focus belong to the outlines on screen: drop them whenever those go away or return.
  const [wasShowing, setWasShowing] = useState(showOutlines);
  if (showOutlines !== wasShowing) {
    setWasShowing(showOutlines);
    setHoverId(null);
    setFocusId(null);
  }

  const onFocusShape = useCallback((id: string, visible: boolean) => {
    setRovingId(id);
    setFocusId(visible ? id : null);
  }, []);
  const onBlurShape = useCallback(() => setFocusId(null), []);
  const onPick = useCallback((id: string) => onSelect(id), [onSelect]);

  const has = (id: string | null): id is string => id !== null && shapes.some((s) => s.id === id);
  const tabStopId = has(rovingId) ? rovingId : has(selectedCsbid) ? selectedCsbid : (shapes[0]?.id ?? null);

  // --- Example fields and the search point -------------------------------------------------------
  // Every example field keeps its labelled point. Once its outline is on screen the label moves to
  // sit beside that outline (below it, or above when there is no room), so it never covers the shape.
  const exampleOutlines = useMemo(() => {
    const rects = new Map<string, Rect>();
    if (shapes.length === 0) return rects;
    const rectOf = new Map(shapes.map((s) => [s.id, s.rect]));
    for (const o of outlines) {
      const rect = rectOf.get(o.csbid);
      if (rect && typeof o.field.fieldId === "string") rects.set(o.field.fieldId, rect);
    }
    return rects;
  }, [outlines, shapes]);
  const placements = placeDemoMarkers(projection, size, demoFields, exampleOutlines, t, locale);
  const reserved = useMemo<Rect[]>(
    () => [
      { x: 0, y: 0, w: 360, h: 112 },
      { x: 0, y: size.h - 76, w: 240, h: 76 },
    ],
    [size.h],
  );
  const [focusX, focusY] = focus ? projection.project([focus.lon, focus.lat]) : [0, 0];

  // --- What the card and the label are about -----------------------------------------------------
  const cardId = showOutlines ? (hoverId ?? focusId) : null;
  const cardShape = cardId ? shapes.find((s) => s.id === cardId) : undefined;
  const cardOutline = cardShape ? outlines.find((o) => o.csbid === cardShape.id) : undefined;
  const selectedShape = selectedCsbid && cardId !== selectedCsbid ? shapes.find((s) => s.id === selectedCsbid) : undefined;
  const exampleFieldId = cardOutline?.field.fieldId;
  const exampleName = exampleFieldId ? demoFields.find((d) => d.id === exampleFieldId)?.name : undefined;

  const noOutlines = showOutlines && !loading && outlines.length === 0;
  // While the map glides away from the counties they stay on screen; the plain grid appears once it settles.
  const showCounties = !beyondCounties || moving;
  const showGrid = beyondCounties && !moving && focus !== null;

  // --- Clearing the selection --------------------------------------------------------------------
  const onFrameClick = (event: MouseEvent<HTMLDivElement>) => {
    if (selectedCsbid === null) return;
    if ((event.target as Element).closest("[data-map-control]")) return;
    onSelect(null);
  };
  const onFrameKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && selectedCsbid !== null) onSelect(null);
  };
  const stepBack = () => {
    setDismissedKey(focusKey);
    // The outlines leave the map, so the choice must too: the parent must not keep a field the grower can no longer see.
    if (selectedCsbid !== null) onSelect(null);
  };

  const bar = scaleBar(projection.pxPerKm);
  const hintId = `${uid}-hint`;

  return (
    <section
      aria-label={beyondCounties && focus ? t("welcome.map.around", { place: focus.label }) : t("welcome.map.sixCountiesLabel")}
      className="flex h-full min-h-[300px] flex-col overflow-hidden rounded-card lg:min-h-[500px] border border-line bg-paper shadow-card"
    >
      <div
        ref={frameRef}
        className="relative min-h-[220px] flex-1 overflow-hidden bg-cream lg:min-h-[440px]"
        onClick={onFrameClick}
        onKeyDown={onFrameKeyDown}
      >
        <svg
          aria-hidden="true"
          focusable="false"
          className="absolute inset-0 size-full"
          viewBox={`0 0 ${size.w} ${size.h}`}
          preserveAspectRatio="xMidYMid slice"
        >
          {showCounties ? (
            <>
              <BaseLayer projection={projection} uid={uid} moving={moving} reserved={reserved} />
              <CountyLabels projection={projection} size={size} avoid={placements.map((p) => p.rect)} moving={moving} />
            </>
          ) : null}
          {showGrid && focus ? <FallbackBase projection={projection} centre={[focus.lon, focus.lat]} /> : null}
        </svg>

        {/* First in the tab order, as it is first on screen; z-10 keeps it clickable above the outlines and points. */}
        <div className="pointer-events-none absolute left-4 top-4 z-10 flex flex-col items-start gap-2">
          {zoomed ? (
            <>
              <div className="pointer-events-auto" data-map-control>
                <Button variant="secondary" size="sm" onClick={stepBack}>
                  <Icon name="arrowLeft" size={16} />
                  {t("welcome.map.back")}
                </Button>
              </div>
              {beyondCounties ? <MapTag icon="map">{t("welcome.map.noCountyMap")}</MapTag> : null}
              {nearbyMock ? <MapTag icon="layers">{t("welcome.map.sampleOutlines")}</MapTag> : null}
              {showOutlines && focusId !== null ? (
                // The same words are already read out through the outlines' description.
                <div aria-hidden="true">
                  <MapTag>{t("welcome.map.keysTag")}</MapTag>
                </div>
              ) : null}
            </>
          ) : (
            <MapTag icon="map">{t("welcome.map.sixCounties")}</MapTag>
          )}
        </div>

        {shapes.length > 0 ? (
          <OutlineLayer
            shapes={shapes}
            size={size}
            tabStopId={tabStopId}
            selectedId={has(selectedCsbid) ? selectedCsbid : null}
            hoverId={hoverId}
            focusId={focusId}
            describedBy={hintId}
            onPick={onPick}
            onHover={setHoverId}
            onFocusShape={onFocusShape}
            onBlurShape={onBlurShape}
          />
        ) : null}

        {focus ? <FocusMarker x={focusX} y={focusY} label={focus.label} showLabel={zoomed && !moving} frameWidth={size.w} /> : null}
        <DemoMarkers placements={placements} selectedDemoId={selectedDemoId} onSelectDemo={onSelectDemo} />

        {selectedShape ? <SelectedLabel shape={selectedShape} frame={size} /> : null}
        {cardShape && cardOutline ? (
          <OutlineCard
            shape={cardShape}
            info={describeField(cardOutline.field, nearbyMock ? sampleInfo(cardOutline.field, demoFields) : undefined, t, locale)}
            selected={cardShape.id === selectedCsbid}
            exampleName={exampleName}
            frame={size}
          />
        ) : null}

        <ScaleBar bar={bar} moving={moving} />

        {loading ? (
          <MapNote>
            <div className="rounded-control border border-line bg-paper px-4 py-3 shadow-lift">
              <LoadingState label={t("welcome.map.loading")} />
            </div>
          </MapNote>
        ) : noOutlines ? (
          <MapNote>
            <EmptyState title={nearbyFailed ? t("welcome.find.lookupFailed.title") : t("welcome.map.noneFound")} className="bg-paper! shadow-lift">
              {nearbyMock
                ? t("welcome.map.sampleView")
                : t("welcome.map.stillRead")}
            </EmptyState>
          </MapNote>
        ) : null}

        <p id={hintId} className="sr-only">
          {t("welcome.map.keysHint")}
        </p>
        <p role="status" className="sr-only">
          {zoomed && focus && !loading
            ? `${t("welcome.map.zoomed", { place: focus.label })} ${
                outlines.length === 0
                  ? nearbyFailed
                    ? `${t("welcome.find.lookupFailed.title")}.`
                    : `${t("welcome.map.noneFound")}.`
                  : t(
                      nearbyMock
                        ? outlines.length === 1
                          ? "welcome.map.foundSample.one"
                          : "welcome.map.foundSample.other"
                        : outlines.length === 1
                          ? "welcome.map.found.one"
                          : "welcome.map.found.other",
                      { count: outlines.length },
                    )
              }`
            : ""}
        </p>
      </div>

      <p className="border-t border-line px-5 py-3 text-[13px] leading-snug text-muted">
        {beyondCounties ? (
          `${t("welcome.map.gridNote")} `
        ) : (
          <>
            {t("welcome.map.countyBoundaries")}{" "}
            <a href={TIGER_URL} target="_blank" rel="noreferrer" className={CAPTION_LINK}>
              US Census Bureau TIGER
            </a>
            .{" "}
          </>
        )}
        {zoomed && nearbyMock ? (
          t("welcome.map.sampleShapes")
        ) : (
          <>
            {t("welcome.map.fieldOutlines")}{" "}
            <a href={CSB_URL} target="_blank" rel="noreferrer" className={CAPTION_LINK}>
              USDA NASS Crop Sequence Boundaries
            </a>
            .
          </>
        )}
        {beyondCounties ? null : ` ${t("welcome.map.shading")}`}
      </p>
    </section>
  );
}
