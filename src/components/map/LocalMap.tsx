"use client";

// Local satellite map (?view=map) for a field outside the six Charlotte-area counties, where the
// water, erosion, frost and bare-month grids do not reach. Instead of a layer map it shows a large
// square NASA satellite picture of the land around the field, with a choice of picture, distance
// and month, a centre pin and a scale bar.
//
// Source: NASA GIBS (Global Imagery Browse Services), a keyless WMS in plain latitude/longitude:
// https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi (docs: https://nasa-gibs.github.io/gibs-api-docs/).
// The address of each picture comes from gibsUrl() in shared/SatelliteTile.tsx; the layers are MODIS
// Terra true colour and NDVI (one pixel is about 250 m) and Blue Marble shaded relief (about 500 m).
//
// Honest about its limits: at 250 m a pixel, a field shows as a few pixels at most, so the caption
// says the picture is the land around the field, not its boundary. If a picture cannot load it
// falls back to the shaded relief map once (the same fallback SatelliteTile uses), then to a calm
// panel with the coordinates and a "Try again" button. Nothing here reads the clock: the four dates
// are fixed constants, so the picture a grower sees does not depend on the day it is opened.

import Link from "next/link";
import { useId, useMemo, useState } from "react";

import { ChoiceGroup, type Choice } from "@/components/map/ChoiceGroup";
import { MapHeader } from "@/components/map/MapHeader";
import { Button, buttonClass } from "@/components/shared/Button";
import { Card } from "@/components/shared/Card";
import { Chip } from "@/components/shared/Chip";
import { missingSources, type FieldInfo, type UnitSystem } from "@/components/shared/fieldMeta";
import { formatCoordinates } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import { fieldHref } from "@/components/shared/nav";
import { GIBS_DEFAULT_DATE, GIBS_LAYERS, gibsUrl, type GibsLayer } from "@/components/shared/SatelliteTile";
import { LoadingState } from "@/components/shared/States";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { formatArea, formatDistanceKm } from "@/components/shared/units";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import type { LoadedField } from "@/lib/content";
import type { Glossary, Source } from "@/lib/types";

/** Pixels asked of the server for the long side of the picture (it is shown at up to about 740 CSS pixels). */
const PICTURE_PX = 720;
const KM_PER_DEGREE = 111.32; // the same figure gibsUrl uses for its box
const GIBS_DOCS = "https://nasa-gibs.github.io/gibs-api-docs/";
const KM_PER_MILE = 1 / 0.621371;

const LAYER_NAME: Record<GibsLayer, string> = {
  truecolor: "True colour",
  ndvi: "Greenness (NDVI)",
  relief: "Shaded relief",
};

const LAYER_CHOICES: readonly Choice<GibsLayer>[] = [
  { value: "truecolor", label: LAYER_NAME.truecolor, hint: "What a camera in space would see." },
  { value: "ndvi", label: LAYER_NAME.ndvi, hint: "How much green growth the land has." },
  { value: "relief", label: LAYER_NAME.relief, hint: "Hills and valleys. A fixed picture with no date." },
];

/** How far the picture looks: the kilometres from the field to each edge. */
const ZOOMS = [
  { key: "3", halfWidthKm: 3, name: "Close" },
  { key: "10", halfWidthKm: 10, name: "Wider" },
  { key: "30", halfWidthKm: 30, name: "Region" },
] as const;
type ZoomKey = (typeof ZOOMS)[number]["key"];

/**
 * Four fixed dates, three months apart, so the grower can see the same place at different times of
 * the year. Constants on purpose: the picture does not change with the day it is opened.
 * `value` is what GIBS is asked for; `text` is the day as the caption reads it.
 */
const PICTURE_DATES = [
  { value: "2025-05-15", month: "May 2025", text: "15 May 2025" },
  { value: "2025-08-15", month: "Aug 2025", text: "15 Aug 2025" },
  { value: "2025-11-15", month: "Nov 2025", text: "15 Nov 2025" },
  { value: "2026-02-10", month: "Feb 2026", text: "10 Feb 2026" },
] as const;

/**
 * The date the picture opens on. The shared default (10 Feb 2026) is a clear winter pass: dry-season
 * brown in the tropics, but mostly snow or cloud north of about 30 degrees, so a field there opens on
 * August instead. The grower can change it either way.
 */
function startingDate(lat: number): string {
  return lat > 30 ? "2025-08-15" : GIBS_DEFAULT_DATE;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

// ---- the picture's frame ----

type Frame = {
  /** Ground width and height of the picture in kilometres (equal unless the box meets a pole or the date line). */
  widthKm: number;
  heightKm: number;
  /** Width over height of the picture as shown. */
  aspect: number;
  /** Size to ask the server for, so pixels are square on the ground and nothing is stretched. */
  pxW: number;
  pxH: number;
  /** Where the field falls in the picture, 0 to 1 from the left and from the top. */
  pinX: number;
  pinY: number;
};

/**
 * The geometry of the square of ground `halfWidthKm` either side of the point, mirroring the box
 * gibsUrl builds (same degrees per kilometre, same clamping). The picture is asked for in square
 * pixels (width over height equal to the ground's), which gives a true-shaped square; gibsUrl's own
 * width and height follow the degrees, which is a plain latitude/longitude picture and stretches
 * east to west away from the equator.
 */
function pictureFrame(lat: number, lon: number, halfWidthKm: number): Frame {
  const cosLat = Math.max(Math.cos((lat * Math.PI) / 180), 1e-6);
  const dLat = halfWidthKm / KM_PER_DEGREE;
  const dLon = halfWidthKm / (KM_PER_DEGREE * cosLat);
  const minLat = clamp(lat - dLat, -90, 90);
  const maxLat = clamp(lat + dLat, -90, 90);
  const minLon = clamp(lon - dLon, -180, 180);
  const maxLon = clamp(lon + dLon, -180, 180);
  const spanLat = Math.max(maxLat - minLat, 1e-9);
  const spanLon = Math.max(maxLon - minLon, 1e-9);

  const widthKm = spanLon * KM_PER_DEGREE * cosLat;
  const heightKm = spanLat * KM_PER_DEGREE;
  const aspect = widthKm / heightKm;
  return {
    widthKm,
    heightKm,
    aspect,
    pxW: aspect >= 1 ? PICTURE_PX : Math.max(16, Math.round(PICTURE_PX * aspect)),
    pxH: aspect >= 1 ? Math.max(16, Math.round(PICTURE_PX / aspect)) : PICTURE_PX,
    pinX: (lon - minLon) / spanLon,
    pinY: (maxLat - lat) / spanLat,
  };
}

/** gibsUrl's address with the picture size replaced by the frame's square-pixel size. */
function pictureUrl(opts: { lat: number; lon: number; halfWidthKm: number; layer: GibsLayer; date: string }, frame: Frame): string {
  return gibsUrl({ ...opts, px: PICTURE_PX }).replace(/WIDTH=\d+&HEIGHT=\d+/, `WIDTH=${frame.pxW}&HEIGHT=${frame.pxH}`);
}

// ---- the scale bar ----

// Round lengths a bar can take, in the unit the grower reads (kilometres, or miles for US fields).
const ROUND_LENGTHS = [0.5, 1, 2, 5, 10, 20, 50];

/** The longest round length that fits in about a third of the picture, and what share of its width that is. */
function scaleBar(widthKm: number, units: UnitSystem): { km: number; share: number } {
  const perUnit = units === "us" ? KM_PER_MILE : 1;
  let best = ROUND_LENGTHS[0] * perUnit;
  for (const length of ROUND_LENGTHS) if (length * perUnit <= widthKm * 0.34) best = length * perUnit;
  return { km: best, share: best / widthKm };
}

/** formatDistanceKm, without the ".0" it adds below ten ("5 km", not "5.0 km"). */
function distanceLabel(km: number, units: UnitSystem): string {
  return formatDistanceKm(km, units).replace(/\.0(?= )/, "");
}

// ---- words ----

/** How a field's size compares with one pixel of the picture on screen; null when the size is unknown. */
function fieldAgainstPixel(acres: number | undefined, resolution: string, units: UnitSystem): string | null {
  const metres = Number.parseFloat(resolution);
  if (acres === undefined || !Number.isFinite(acres) || acres <= 0 || !Number.isFinite(metres) || metres <= 0) return null;
  const pixelAcres = (metres * metres) / 4046.86;
  const field = formatArea(acres, units);
  const pixel = formatArea(pixelAcres, units);
  if (!field || !pixel) return null;
  if (acres < pixelAcres) {
    return `At the size we have for your field (${field}) it is smaller than one pixel (${pixel}), so this shows the land around it, not its boundary.`;
  }
  const pixels = Math.max(2, Math.round(acres / pixelAcres));
  return `One pixel covers ${pixel}. At the size we have for your field (${field}) it is about ${pixels} pixels, so this shows the land around it, not its boundary.`;
}

/** The place as a sentence can carry it: coordinates read badly after "For", so those become "this spot". */
function placeInWords(place: string): string {
  return /^\d/.test(place) ? "this spot" : place;
}

// ---- the component ----

export function LocalMap({ field, info, glossary }: { field: LoadedField; info: FieldInfo; glossary?: Glossary }) {
  const [layer, setLayer] = useState<GibsLayer>("truecolor");
  const [zoomKey, setZoomKey] = useState<ZoomKey>("10");
  const [date, setDate] = useState<string>(() => startingDate(field.lat));
  // Addresses that failed to load, and ones that have. Keeping the addresses (not a step counter)
  // means a new layer, distance or date starts clean, and a repeated report changes nothing.
  const [failed, setFailed] = useState<readonly string[]>([]);
  const [loaded, setLoaded] = useState<readonly string[]>([]);

  const headingId = useId();
  const titleId = useId();
  const layerHeadingId = useId();
  const zoomHeadingId = useId();
  const dateHeadingId = useId();

  const zoom = ZOOMS.find((z) => z.key === zoomKey) ?? ZOOMS[1];
  const frame = useMemo(() => pictureFrame(field.lat, field.lon, zoom.halfWidthKm), [field.lat, field.lon, zoom.halfWidthKm]);
  const units = info.units;
  const point = { lat: field.lat, lon: field.lon, halfWidthKm: zoom.halfWidthKm, date };

  const wanted = pictureUrl({ ...point, layer }, frame);
  const reliefUrl = layer === "relief" ? null : pictureUrl({ ...point, layer: "relief" }, frame);
  const showing: { url: string; layer: GibsLayer } | null = !failed.includes(wanted)
    ? { url: wanted, layer }
    : reliefUrl && !failed.includes(reliefUrl)
      ? { url: reliefUrl, layer: "relief" }
      : null;
  const fellBack = showing !== null && showing.layer !== layer;

  const markFailed = (url: string) => setFailed((prev) => (prev.includes(url) ? prev : [...prev, url]));
  const markLoaded = (url: string) => setLoaded((prev) => (prev.includes(url) ? prev : [...prev, url]));

  const shownLayer = showing?.layer ?? layer;
  const spec = GIBS_LAYERS[shownLayer];
  const dated = spec.dated;
  const dateInfo = PICTURE_DATES.find((d) => d.value === date) ?? PICTURE_DATES[PICTURE_DATES.length - 1];
  const across = distanceLabel(frame.widthKm, units);
  const coordinates = formatCoordinates(field.lat, field.lon);
  const bar = scaleBar(frame.widthKm, units);

  const zoomChoices: readonly Choice<ZoomKey>[] = ZOOMS.map((z) => ({
    value: z.key,
    label: z.name,
    hint: <span className="figure">{distanceLabel(z.halfWidthKm * 2, units)}</span>,
    ariaLabel: `${z.name}, ${distanceLabel(z.halfWidthKm * 2, units)} across`,
  }));
  const dateChoices: readonly Choice<string>[] = PICTURE_DATES.map((d) => ({ value: d.value, label: d.month }));

  const source: Source = {
    dataset: `GIBS, ${spec.label}`,
    provider: "NASA",
    url: GIBS_DOCS,
    years: dated ? dateInfo.text : undefined,
    resolution: `one pixel is about ${spec.resolution}`,
  };
  const pixelNote = fieldAgainstPixel(field.acres, spec.resolution, units);
  const noData = missingSources(info, "map");
  const place = placeInWords(info.place);
  const alt = `NASA satellite picture, ${spec.label}${dated ? `, ${dateInfo.text}` : ""}, centred on your field at ${coordinates ?? "the chosen point"}, about ${across} across.`;

  return (
    <section aria-labelledby={headingId}>
      <MapHeader id={headingId} title="Satellite map of your field">
        NASA satellite pictures of the land around {place}. Choose the picture, how far out it looks and the month.
      </MapHeader>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 md:mt-8 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Left: the picture. */}
        <div className="flex min-w-0 flex-col gap-4">
          <Card padded={false} className="overflow-hidden">
            <div className="flex flex-wrap items-start justify-between gap-4 px-4 pb-3.5 pt-4 sm:px-5">
              <div className="min-w-0">
                <h3 id={titleId} className="text-h3">
                  {LAYER_NAME[shownLayer]}
                  {dated ? (
                    <>
                      {" in "}
                      <span className="figure text-[22px] font-medium">{dateInfo.month}</span>
                    </>
                  ) : null}
                </h3>
                <p className="mt-1 text-small text-loam-2">
                  {coordinates ? (
                    <>
                      Centred on <span className="figure">{coordinates}</span>, about <span className="figure">{across}</span> across
                    </>
                  ) : (
                    <>
                      About <span className="figure">{across}</span> across
                    </>
                  )}
                </p>
              </div>
              <Chip tone="soft" icon="globe">
                NASA satellite
              </Chip>
            </div>

            <PictureBox
              showing={showing}
              frame={frame}
              alt={alt}
              loaded={showing !== null && loaded.includes(showing.url)}
              onLoaded={markLoaded}
              onFailed={markFailed}
              onRetry={() => setFailed([])}
              coordinates={coordinates}
              scale={{ label: distanceLabel(bar.km, units), share: bar.share }}
            />

            <div className="flex flex-col gap-2 px-5 pt-3.5 pb-4">
              {showing ? <SourceCaption sources={[source]} /> : <p className="text-caption text-muted">NASA GIBS satellite picture: not loaded.</p>}
              {showing && pixelNote ? <p className="text-caption leading-snug text-loam-2">{pixelNote}</p> : null}
              {showing && !pixelNote ? (
                <p className="text-caption leading-snug text-loam-2">
                  One pixel is about <span className="figure">{spec.resolution}</span> across, so this shows the land around your field, not its boundary.
                </p>
              ) : null}
              {showing && shownLayer === "ndvi" ? (
                <p className="text-caption leading-snug text-loam-2">This is an 8-day composite, so it covers a short period near the date shown.</p>
              ) : null}
              {fellBack ? (
                <p className="text-caption leading-snug text-loam-2">
                  The {LAYER_NAME[layer].toLowerCase()} picture did not load, so this is the shaded relief map instead.
                </p>
              ) : null}
              {noData.length > 0 ? (
                <p className="text-caption leading-snug text-muted">
                  {noData.join(" and ")} had no data for this spot when we asked, so the picture may be blank.
                </p>
              ) : null}
            </div>
          </Card>

          {/* Why this map differs from the six-county layer map, and the way to the field's own findings. */}
          <aside className="rounded-card border border-sage bg-teal-soft px-4 py-5 sm:px-6">
            <h3 className="text-h4">Why a satellite picture here?</h3>
            <p className="mt-2 max-w-[560px] text-body text-loam">
              The water, erosion, frost and bare-month maps are worked out for the six Charlotte-area counties only. For {place} we show NASA satellite
              pictures around your field instead.
            </p>
            <Link href={fieldHref(field.id, { view: "story" })} className={buttonClass("primary", "sm", "mt-4")}>
              Read your field&rsquo;s own findings
              <Icon name="arrowRight" size={16} />
            </Link>
          </aside>
        </div>

        {/* Right: the choices, and how to read the picture. */}
        <div className="flex flex-col gap-4">
          <Card padded={false} className="divide-y divide-line">
            <section aria-labelledby={layerHeadingId} className="px-5 py-4">
              <h3 id={layerHeadingId} className="text-h4">
                Picture
              </h3>
              <div className="mt-3">
                <ChoiceGroup value={layer} onChange={setLayer} choices={LAYER_CHOICES} labelledBy={layerHeadingId} />
              </div>
            </section>

            <section aria-labelledby={zoomHeadingId} className="px-5 py-4">
              <h3 id={zoomHeadingId} className="text-h4">
                How far out
              </h3>
              <div className="mt-3">
                <ChoiceGroup value={zoomKey} onChange={setZoomKey} choices={zoomChoices} labelledBy={zoomHeadingId} columns={3} />
              </div>
              <p className="mt-3 text-caption leading-snug text-loam-2">The width of the picture, from one edge to the other.</p>
            </section>

            <section aria-labelledby={dateHeadingId} className="px-5 py-4">
              <h3 id={dateHeadingId} className="text-h4">
                Month
              </h3>
              {GIBS_LAYERS[layer].dated ? (
                <>
                  <div className="mt-3">
                    <ChoiceGroup value={date} onChange={setDate} choices={dateChoices} labelledBy={dateHeadingId} columns={2} />
                  </div>
                  <p className="mt-3 text-caption leading-snug text-loam-2">
                    The same place at four times of the year: compare how green or bare the land looks from one month to the next.
                  </p>
                </>
              ) : (
                <p className="mt-2 text-small text-loam-2">Shaded relief has no date. It is the same in every month.</p>
              )}
            </section>

            <ReadingGuide layer={shownLayer} glossary={glossary} />
          </Card>
        </div>
      </div>
    </section>
  );
}

/** How to read the picture on screen, in words. For NDVI, the glossary's own line comes with it. */
function ReadingGuide({ layer, glossary }: { layer: GibsLayer; glossary?: Glossary }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="px-5 py-4">
      <h3 id={headingId} className="text-h4">
        Reading the picture
      </h3>
      {layer === "ndvi" ? (
        <>
          {/* NASA's own colour scale, described in words: we do not redraw it or turn it into numbers. */}
          <div aria-hidden="true" className="mt-3 flex items-center gap-2 text-caption font-medium text-loam-2">
            <span>Browner</span>
            <span className="h-px flex-1 bg-loam-2/40" />
            <Icon name="arrowRight" size={16} />
            <span>Greener</span>
          </div>
          <p className="mt-2 text-small text-loam">Browner means less green growth, greener means more.</p>
          <p className="mt-2 text-caption leading-snug text-loam-2">
            The colours are NASA&rsquo;s own scale, shown as drawn. A blank patch means the satellite had no usable reading there.
          </p>
          {glossary ? <WhatDoesThisMean glossary={glossary} glossaryKey="ndvi" className="mt-3" /> : null}
        </>
      ) : layer === "truecolor" ? (
        <p className="mt-2 text-small text-loam">Greens are plants, tans and browns are bare soil, and white is cloud.</p>
      ) : (
        <p className="mt-2 text-small text-loam">
          A fixed picture of the land and sea, lit from one side so hills and valleys stand out. It is not recent and cannot show crops.
        </p>
      )}
    </section>
  );
}

/**
 * The square picture with its pin, north mark and scale bar drawn over it. Shows a calm panel when
 * no picture could load. The overlays are hidden from screen readers: the picture's alt text says
 * where it is centred and how far across it looks.
 */
function PictureBox({
  showing,
  frame,
  alt,
  loaded,
  onLoaded,
  onFailed,
  onRetry,
  coordinates,
  scale,
}: {
  showing: { url: string; layer: GibsLayer } | null;
  frame: Frame;
  alt: string;
  loaded: boolean;
  onLoaded: (url: string) => void;
  onFailed: (url: string) => void;
  onRetry: () => void;
  coordinates: string | null;
  scale: { label: string; share: number };
}) {
  if (!showing) {
    return (
      <div className="flex aspect-square w-full flex-col items-center justify-center gap-3 border-y border-line bg-cream px-8 text-center">
        <Icon name="globe" size={24} className="text-muted" />
        {coordinates ? <p className="figure text-body text-loam">{coordinates}</p> : null}
        <p className="max-w-[360px] text-small text-loam-2">
          The NASA picture did not load. Check your connection: the rest of Exo Crop does not need it.
        </p>
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <Icon name="reset" size={16} />
          Try again
        </Button>
      </div>
    );
  }

  return (
    // @container: the scale bar is sized in cqw (a share of this box's width), so it stays true as the box resizes.
    <div className="@container relative w-full overflow-hidden border-y border-line bg-cream" style={{ aspectRatio: frame.aspect }}>
      {loaded ? null : <LoadingState label="Loading the NASA picture" className="absolute inset-0 justify-center" />}
      {/* Plain img: next/image would need a remote-pattern config for GIBS. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        // A new address is a new element, so a failure of the first never carries over to the retry.
        key={showing.url}
        src={showing.url}
        alt={alt}
        width={frame.pxW}
        height={frame.pxH}
        decoding="async"
        className={`absolute inset-0 block size-full object-cover transition-opacity duration-300 motion-reduce:transition-none ${loaded ? "opacity-100" : "opacity-0"}`}
        onLoad={() => onLoaded(showing.url)}
        onError={() => onFailed(showing.url)}
        // The server renders this img, so it can finish or fail before React attaches its handlers.
        ref={(el) => {
          if (!el || !el.complete) return;
          if (el.naturalWidth === 0) onFailed(showing.url);
          else onLoaded(showing.url);
        }}
      />

      {loaded ? (
        <>
          {/* The field: a teal dot in a white ring at its place in the picture. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute size-[22px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-paper bg-teal shadow-[0_0_0_1px_rgb(18_38_42/0.35),0_2px_8px_rgb(18_38_42/0.45)]"
            style={{ left: `${(frame.pinX * 100).toFixed(2)}%`, top: `${(frame.pinY * 100).toFixed(2)}%` }}
          />
          {/* North is up: a picture in latitude and longitude is always drawn this way. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 right-3 flex flex-col items-center rounded-md bg-teal-deep/80 px-2 py-1 text-paper"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 11V2M2.5 5.5L6 2l3.5 3.5" />
            </svg>
            <span className="text-caption leading-none font-medium">N</span>
          </span>
          {/* Scale bar, in kilometres (miles for a field in the United States). */}
          <span aria-hidden="true" className="pointer-events-none absolute bottom-3 left-3 flex flex-col items-start gap-1 rounded-md bg-teal-deep/80 px-2.5 py-1.5 text-paper">
            <span className="figure text-caption leading-none">{scale.label}</span>
            <span className="block h-1.5 border-x-[1.5px] border-b-[1.5px] border-paper" style={{ width: `${(scale.share * 100).toFixed(2)}cqw` }} />
          </span>
        </>
      ) : null}
    </div>
  );
}
