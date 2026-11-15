"use client";

/**
 * A plate of NASA GIBS satellite tiles around one point, for the descent. An absolutely positioned,
 * zero-size layer whose origin is the field point: tile (dx, dy) offsets are measured from it, so the
 * parent places the whole plate with one transform, `translate(pointScreenX, pointScreenY) scale(s)`
 * (transform-origin is 0 0), and sets its opacity. Tiles are plain <img> elements (256 px each, so s
 * is screen pixels per tile pixel).
 *
 * Tile source and layer: see imagery.ts (NASA GIBS WMTS, Landsat WELD annual true colour,
 * https://nasa-gibs.github.io/gibs-api-docs/). The tiles are fetched live, never bundled.
 *
 * GIBS answers 200 with a pure black tile where a layer has no data (open ocean), so each loaded tile is
 * sampled once and a black one is hidden and counted as `empty`, not shown as a black block over the
 * Earth beneath. The image CORS header (access-control-allow-origin: *) makes that read possible.
 * Progress is reported through `onProgress` (event handlers only, never during render).
 */

import { memo, useCallback, useMemo, useRef, type Ref, type SyntheticEvent } from "react";

import { TILE_PX, plateTiles } from "@/components/globe/imagery";

export type PlateProgress = {
  /** Tiles in the plate (rows past a pole are not counted). */
  total: number;
  /** Tiles that loaded and hold imagery. */
  loaded: number;
  /** Tiles that loaded but are pure black: the layer has no data there (open ocean, far polar). */
  empty: number;
  /** Tiles that failed to load (offline, blocked, server error). */
  failed: number;
  /** The tile under the field point: still loading, ready with imagery, or unusable. */
  centre: "pending" | "ready" | "unusable";
};

export type ImageryPlateProps = {
  lat: number;
  lon: number;
  /** Web Mercator zoom of the tiles (0 to 12). */
  zoom: number;
  cols: number;
  rows: number;
  /** The plate's layer element, for the parent's per-frame transform and opacity. */
  ref?: Ref<HTMLDivElement>;
  onProgress?: (progress: PlateProgress) => void;
};

type Status = "loaded" | "empty" | "failed";

// Tiles are drawn one tile-pixel larger than 256 so neighbours overlap and no hairline seam shows
// between them when the plate is scaled to a fractional size.
const DRAWN_PX = TILE_PX + 1;

// The sheet's edges fade to transparent so a plate that is smaller than the screen melts into the
// Earth beneath instead of showing a hard rectangle.
const FEATHER = "12%";
const FEATHER_MASK =
  `linear-gradient(to right, transparent 0, #000 ${FEATHER}, #000 calc(100% - ${FEATHER}), transparent 100%), ` +
  `linear-gradient(to bottom, transparent 0, #000 ${FEATHER}, #000 calc(100% - ${FEATHER}), transparent 100%)`;

let probe: CanvasRenderingContext2D | null | undefined;

/** True when the tile is (almost) pure black on every part of it: GIBS's "no data". */
function isNoData(img: HTMLImageElement): boolean {
  try {
    if (probe === undefined) {
      const canvas = document.createElement("canvas");
      canvas.width = 8;
      canvas.height = 8;
      probe = canvas.getContext("2d", { willReadFrequently: true });
    }
    if (!probe) return false;
    probe.drawImage(img, 0, 0, 8, 8);
    const px = probe.getImageData(0, 0, 8, 8).data;
    for (let i = 0; i < px.length; i += 4) {
      if (Math.max(px[i], px[i + 1], px[i + 2]) >= 8) return false;
    }
    return true;
  } catch {
    // A tainted canvas (no CORS) cannot be read: treat the tile as imagery.
    return false;
  }
}

function PlateImpl({ lat, lon, zoom, cols, rows, ref, onProgress }: ImageryPlateProps) {
  const layout = useMemo(() => {
    const tiles = plateTiles(lat, lon, zoom, cols, rows);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let centre = -1;
    tiles.forEach((t, i) => {
      minX = Math.min(minX, t.dx);
      minY = Math.min(minY, t.dy);
      maxX = Math.max(maxX, t.dx + TILE_PX);
      maxY = Math.max(maxY, t.dy + TILE_PX);
      if (t.dx <= 0 && t.dx + TILE_PX > 0 && t.dy <= 0 && t.dy + TILE_PX > 0) centre = i;
    });
    if (tiles.length === 0) {
      minX = 0;
      minY = 0;
      maxX = 0;
      maxY = 0;
    }
    return { tiles, minX, minY, width: maxX - minX, height: maxY - minY, centre };
  }, [cols, lat, lon, rows, zoom]);

  const status = useRef(new Map<number, Status>());

  const settle = useCallback(
    (index: number, img: HTMLImageElement | null, next: Status) => {
      if (status.current.has(index)) return; // already counted (a cached tile can report twice)
      status.current.set(index, next);
      if (img && next !== "loaded") img.style.visibility = "hidden";
      let loaded = 0;
      let empty = 0;
      let failed = 0;
      for (const s of status.current.values()) {
        if (s === "loaded") loaded++;
        else if (s === "empty") empty++;
        else failed++;
      }
      const centreStatus = status.current.get(layout.centre);
      onProgress?.({
        total: layout.tiles.length,
        loaded,
        empty,
        failed,
        centre: centreStatus === undefined ? "pending" : centreStatus === "loaded" ? "ready" : "unusable",
      });
    },
    [layout, onProgress],
  );

  const onLoad = useCallback(
    (index: number, e: SyntheticEvent<HTMLImageElement>) => {
      const img = e.currentTarget;
      settle(index, img, isNoData(img) ? "empty" : "loaded");
    },
    [settle],
  );

  const onError = useCallback(
    (index: number, e: SyntheticEvent<HTMLImageElement>) => settle(index, e.currentTarget, "failed"),
    [settle],
  );

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 size-0 select-none"
      style={{ transformOrigin: "0 0", opacity: 0 }}
    >
      <div
        className="absolute"
        style={{
          left: layout.minX,
          top: layout.minY,
          width: layout.width,
          height: layout.height,
          maskImage: FEATHER_MASK,
          maskComposite: "intersect",
          WebkitMaskImage: FEATHER_MASK,
          WebkitMaskComposite: "source-in",
        }}
      >
        {layout.tiles.map((t, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- GIBS tiles are positioned and scaled by hand every frame; next/image would only get in the way
          <img
            key={t.url}
            src={t.url}
            alt=""
            aria-hidden="true"
            draggable={false}
            decoding="async"
            crossOrigin="anonymous"
            referrerPolicy="no-referrer"
            width={DRAWN_PX}
            height={DRAWN_PX}
            className="absolute max-w-none select-none"
            style={{ left: t.dx - layout.minX, top: t.dy - layout.minY, width: DRAWN_PX, height: DRAWN_PX }}
            onLoad={(e) => onLoad(i, e)}
            onError={(e) => onError(i, e)}
          />
        ))}
      </div>
    </div>
  );
}

export const ImageryPlate = memo(PlateImpl);
