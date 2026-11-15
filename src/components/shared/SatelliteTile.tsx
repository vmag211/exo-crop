"use client";

// A square NASA satellite picture around a point: the real ground, not an illustration.
// Source: NASA GIBS (Global Imagery Browse Services), a keyless WMS in plain latitude/longitude.
// https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=<layer>&CRS=EPSG:4326&BBOX=<minLat>,<minLon>,<maxLat>,<maxLon>&WIDTH=<w>&HEIGHT=<h>&FORMAT=<format>&TIME=<date>
// Docs: https://nasa-gibs.github.io/gibs-api-docs/ (WMS 1.3.0 with EPSG:4326 takes the box as lat,lon).
//
// These layers are coarse (one pixel is about 250 m for MODIS, 500 m for the relief map), so a
// field shows as a few pixels at most: the picture shows the landscape around the field, and the
// caption says so. If the network is down the tile falls back to the relief map once, then to a
// calm panel with the coordinates.

import { useState } from "react";

import { formatCoordinates } from "@/components/shared/format";
import { monthShort } from "@/components/shared/seasons";
import { useLocale, useT } from "@/lib/i18n/client";
import { translate } from "@/lib/i18n/translate";
import type { Locale } from "@/lib/i18n/locales";

export type GibsLayer = "truecolor" | "ndvi" | "relief";

/** The GIBS layers used, with their coarse native resolution (for the caption). */
export const GIBS_LAYERS: Record<GibsLayer, { id: string; format: "image/jpeg" | "image/png"; label: string; resolution: string; dated: boolean }> = {
  truecolor: { id: "MODIS_Terra_CorrectedReflectance_TrueColor", format: "image/jpeg", label: "MODIS Terra true color", resolution: "250 m", dated: true },
  ndvi: { id: "MODIS_Terra_NDVI_8Day", format: "image/png", label: "MODIS Terra greenness (NDVI), 8-day", resolution: "250 m", dated: true },
  relief: { id: "BlueMarble_ShadedRelief_Bathymetry", format: "image/jpeg", label: "Blue Marble shaded relief", resolution: "500 m", dated: false },
};

/** A winter day with a clear MODIS true-color pass; the default picture date. */
export const GIBS_DEFAULT_DATE = "2026-02-10";

/**
 * A clear winter pass in the tropics; August north of about 30°N, where February is snow or cloud.
 */
export function defaultTileDate(lat: number): string {
  return lat > 30 ? "2025-08-15" : GIBS_DEFAULT_DATE;
}

const KM_PER_DEGREE = 111.32;
const GIBS_WMS = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi"; // NASA GIBS WMS, keyless

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
/** A usable YYYY-MM-DD, else the default date. */
const validDate = (date: string | undefined) => (date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : GIBS_DEFAULT_DATE);
const degrees = (value: number) => value.toFixed(5);

/**
 * The GIBS image URL for a square of ground, `halfWidthKm` either side of the point.
 * `px` is the longer side in pixels; the other side is in proportion to the box's degrees, so the
 * picture is not stretched. `date` (YYYY-MM-DD) applies to dated layers only; a malformed date
 * falls back to GIBS_DEFAULT_DATE. The box is clamped to valid latitudes and longitudes.
 */
export function gibsUrl(opts: { lat: number; lon: number; halfWidthKm: number; layer: GibsLayer; date?: string; px: number }): string {
  const { lat, lon, halfWidthKm, layer } = opts;
  const spec = GIBS_LAYERS[layer];

  const dLat = halfWidthKm / KM_PER_DEGREE;
  const dLon = halfWidthKm / (KM_PER_DEGREE * Math.max(Math.cos((lat * Math.PI) / 180), 1e-6));
  const minLat = clamp(lat - dLat, -90, 90);
  const maxLat = clamp(lat + dLat, -90, 90);
  const minLon = clamp(lon - dLon, -180, 180);
  const maxLon = clamp(lon + dLon, -180, 180);

  // The longer side is `px`; the shorter one follows the degrees of the (clamped) box.
  const px = clamp(Math.round(opts.px), 16, 2048);
  const spanLat = Math.max(maxLat - minLat, 1e-9);
  const spanLon = Math.max(maxLon - minLon, 1e-9);
  const longer = Math.max(spanLat, spanLon);
  const width = clamp(Math.round((px * spanLon) / longer), 16, px);
  const height = clamp(Math.round((px * spanLat) / longer), 16, px);

  let url =
    `${GIBS_WMS}?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=${spec.id}&CRS=EPSG:4326` +
    `&BBOX=${degrees(minLat)},${degrees(minLon)},${degrees(maxLat)},${degrees(maxLon)}` +
    `&WIDTH=${width}&HEIGHT=${height}&FORMAT=${spec.format}`;
  if (spec.dated) url += `&TIME=${validDate(opts.date)}`;
  return url;
}

/** The layer's name for the caption in the given language (the product names stay as they are). */
export function gibsLayerLabel(layer: GibsLayer, locale: Locale = "en"): string {
  return locale === "en" ? GIBS_LAYERS[layer].label : translate(locale, `shared.gibs.${layer}`);
}

/** "2026-02-10" -> "10 Feb 2026" / "10 feb 2026", read straight from the text (no time zone involved). */
function dayText(date: string | undefined, locale: Locale): string {
  const iso = validDate(date);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const name = m ? monthShort(locale)[Number(m[2]) - 1] : undefined;
  const month = name !== undefined && locale !== "en" ? name.toLowerCase() : name;
  return m && month ? `${Number(m[3])} ${month} ${m[1]}` : iso;
}

/**
 * A square NASA satellite picture centred on a point, with a white-ringed teal pin on it.
 * `label` is the alt text ("Satellite view around Union County corn field"). If the picture
 * cannot load it retries once with the relief map, then shows a cream panel with the coordinates.
 * With `caption`, a 12 px line names the layer, its date and how coarse a pixel is: the tile
 * shows the landscape around the field, not the field's own boundary.
 * `size` is the side of the square in CSS pixels.
 */
export function SatelliteTile({
  lat,
  lon,
  label,
  halfWidthKm = 6,
  size = 206,
  layer = "truecolor",
  date,
  caption = false,
  className = "",
}: {
  lat: number;
  lon: number;
  label: string;
  /** Kilometers from the point to each edge of the picture. */
  halfWidthKm?: number;
  /** Side of the square, in CSS pixels. */
  size?: number;
  layer?: GibsLayer;
  /** YYYY-MM-DD; used by dated layers only. Without it, `defaultTileDate(lat)`. */
  date?: string;
  /** Show the 12 px source line below the picture. */
  caption?: boolean;
  className?: string;
}) {
  const t = useT();
  const locale = useLocale();
  const px = clamp(Math.round(size), 32, 1024);
  const day = date ?? defaultTileDate(lat);
  const wanted = gibsUrl({ lat, lon, halfWidthKm, layer, date: day, px });
  const relief = layer === "relief" ? null : gibsUrl({ lat, lon, halfWidthKm, layer: "relief", px });

  // Addresses that failed to load. Keeping the addresses (not a step counter) means a new point,
  // layer or date starts clean, and a repeated error report changes nothing.
  const [failed, setFailed] = useState<readonly string[]>([]);
  const markFailed = (url: string) => setFailed((prev) => (prev.includes(url) ? prev : [...prev, url]));

  const showing: { url: string; layer: GibsLayer } | null = !failed.includes(wanted)
    ? { url: wanted, layer }
    : relief && !failed.includes(relief)
      ? { url: relief, layer: "relief" }
      : null;

  const shownSpec = showing ? GIBS_LAYERS[showing.layer] : null;
  const coordinates = formatCoordinates(lat, lon, locale);

  return (
    <figure className={`m-0 shrink-0 ${className}`} style={{ width: size }}>
      <div className="relative overflow-hidden rounded-control border border-line bg-cream" style={{ width: size, height: size }}>
        {showing ? (
          <>
            {/* Plain img: next/image would need a remote-pattern config for GIBS. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              // A new address is a new element, so a failure of the first never carries over to the retry.
              key={showing.url}
              src={showing.url}
              alt={label}
              width={size}
              height={size}
              loading="lazy"
              decoding="async"
              className="block size-full object-cover"
              onError={() => markFailed(showing.url)}
              // The server renders this img, so it can fail before React attaches onError (offline on first load).
              ref={(el) => {
                if (el && el.complete && el.naturalWidth === 0) markFailed(showing.url);
              }}
            />
            <span
              aria-hidden
              className="pointer-events-none absolute left-1/2 top-1/2 size-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-paper bg-teal shadow-[0_1px_5px_rgb(18_38_42/0.5)]"
            />
          </>
        ) : (
          <div role="img" aria-label={label} className="flex size-full flex-col items-center justify-center gap-1.5 px-4 text-center">
            {coordinates ? <p className="figure text-sm text-loam">{coordinates}</p> : null}
            <p className="text-xs text-muted">{t("shared.gibs.unavailable")}</p>
          </div>
        )}
      </div>
      {caption && shownSpec ? (
        <figcaption className="mt-1.5 text-pretty text-xs leading-snug text-muted">
          NASA GIBS · {gibsLayerLabel(showing?.layer ?? layer, locale)} · {shownSpec.dated ? dayText(day, locale) : t("shared.gibs.noDate")} ·{" "}
          {t("shared.gibs.pixel", { resolution: shownSpec.resolution })}
        </figcaption>
      ) : null}
    </figure>
  );
}
