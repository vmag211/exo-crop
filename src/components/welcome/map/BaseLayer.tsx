// The quiet part of the welcome map: the six counties on a soft sage wash with a gentle paper-cut
// edge, their neighbours as plain outlines, a faint latitude and longitude grid, and county names.
// All of it is decoration around the shared county outlines: the shading is a made-up texture,
// not terrain, and the map says so in its caption.

import { memo } from "react";

import { CONTEXT_COUNTIES, CORE_COUNTIES, type CountyShape } from "@/components/shared/geo/counties";
import { CountyBase } from "@/components/shared/geo/CountyBase";
import type { Projection } from "@/components/shared/geo/projection";
import { graticule, rectAround, rectsTouch, ringBounds, ringCentroid, type Rect, type Size } from "@/components/welcome/map/view";
import { useT } from "@/lib/i18n/client";

/** Side of the repeating texture tile, in pixels. */
const TILE = 480;

/** Counties are named only while a county is smaller than the frame; zoomed in they would float. */
export const LABELS_BELOW_PX_PER_KM = 20;

/** The labels fade out while the map is moving, so they never flicker through their thresholds. */
const FADE = { transition: "opacity 150ms ease-out" } as const;

export const BaseLayer = memo(function BaseLayer({
  projection,
  uid,
  moving,
  reserved,
}: {
  projection: Projection;
  /** Makes the ids of the texture and clip path unique when two maps share a page. */
  uid: string;
  moving: boolean;
  /** Screen areas the controls sit on: grid labels keep out of them. */
  reserved: readonly Rect[];
}) {
  const core = CORE_COUNTIES.map((county) => projection.path(county.rings)).join("");
  const t = useT();
  const grid = graticule(projection, 170, t("welcome.geo.west"));
  const { width, height } = projection;
  const grainId = `${uid}-grain`;
  const washId = `${uid}-wash`;
  const clipId = `${uid}-core`;

  return (
    <>
      <defs>
        {/* Soft mottling: fractal noise kept only as a faint alpha, tinted with the sage token. */}
        <filter id={grainId} x={0} y={0} width={TILE} height={TILE} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.006 0.01" numOctaves={3} seed={11} stitchTiles="stitch" result="noise" />
          <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.5 0 0 0 -0.45" result="alpha" />
          <feFlood style={{ floodColor: "var(--color-sage)" }} result="tint" />
          <feComposite in="tint" in2="alpha" operator="in" />
        </filter>
        <pattern id={washId} width={TILE} height={TILE} patternUnits="userSpaceOnUse">
          <rect width={TILE} height={TILE} fill="var(--color-teal-soft)" />
          <rect width={TILE} height={TILE} filter={`url(#${grainId})`} opacity={0.55} />
        </pattern>
        <clipPath id={clipId}>
          <path d={core} />
        </clipPath>
      </defs>

      <CountyBase projection={projection} labels={false} fill={`url(#${washId})`} />

      {/* A paper-cut edge inside the six counties: a soft shade, a shadow low right and a light edge high left. */}
      <g clipPath={`url(#${clipId})`} fill="none" strokeLinejoin="round" strokeLinecap="round">
        <path d={core} stroke="var(--color-loam)" strokeOpacity={0.035} strokeWidth={16} />
        <path d={core} stroke="var(--color-loam)" strokeOpacity={0.045} strokeWidth={8} />
        <path d={core} stroke="var(--color-loam)" strokeOpacity={0.1} strokeWidth={3} transform="translate(-1.5 -1.5)" />
        <path d={core} stroke="var(--color-paper)" strokeOpacity={0.75} strokeWidth={2} transform="translate(1.2 1.2)" />
      </g>

      <g style={{ ...FADE, opacity: moving ? 0 : 1 }}>
        <g stroke="var(--color-loam)" strokeOpacity={0.14} strokeWidth={1} strokeDasharray="1 6" strokeLinecap="round">
          {grid.lats.map((l) => (
            <line key={`lat-${l.at}`} x1={0} x2={width} y1={l.y} y2={l.y} />
          ))}
          {grid.lons.map((l) => (
            <line key={`lon-${l.at}`} x1={l.x} x2={l.x} y1={0} y2={height} />
          ))}
        </g>
        <g
          fill="var(--color-loam-2)"
          fontFamily="var(--font-mono)"
          fontSize={11}
          stroke="var(--color-paper)"
          strokeWidth={3}
          strokeOpacity={0.7}
          strokeLinejoin="round"
          style={{ paintOrder: "stroke" }}
        >
          {grid.lats
            .filter((l) => l.y > 24 && l.y < height - 24 && !reserved.some((r) => rectsTouch(r, { x: width - 72, y: l.y - 10, w: 64, h: 14 })))
            .map((l) => (
              <text key={`lat-${l.at}`} x={width - 10} y={l.y - 5} textAnchor="end">
                {l.label}
              </text>
            ))}
          {grid.lons
            .filter((l) => l.x > 24 && l.x < width - 24 && !reserved.some((r) => rectsTouch(r, { x: l.x + 2, y: 6, w: 64, h: 14 })))
            .map((l) => (
              <text key={`lon-${l.at}`} x={l.x + 5} y={17}>
                {l.label}
              </text>
            ))}
        </g>
      </g>
    </>
  );
});

// ---------------------------------------------------------------------------
// County names

type Site = { name: string; core: boolean; lon: number; lat: number };

/** The name goes at the centre of a county's biggest piece. */
function siteOf(county: CountyShape, core: boolean): Site {
  let biggest = county.rings[0];
  let biggestArea = -1;
  for (const ring of county.rings) {
    const box = ringBounds(ring);
    const area = (box.east - box.west) * (box.north - box.south);
    if (area > biggestArea) {
      biggestArea = area;
      biggest = ring;
    }
  }
  const [lon, lat] = ringCentroid(biggest);
  return { name: county.name, core, lon, lat };
}

// The six counties first: they are placed first, so they win any clash with a neighbour's name.
const SITES: Site[] = [...CORE_COUNTIES.map((c) => siteOf(c, true)), ...CONTEXT_COUNTIES.map((c) => siteOf(c, false))];

/** A try at each of these shifts (px), in order, before a name is dropped. */
const SHIFTS: readonly (readonly [number, number])[] = [[0, 0], [0, 22], [0, -22], [0, 44]];

export function CountyLabels({
  projection,
  size,
  avoid,
  moving,
}: {
  projection: Projection;
  size: Size;
  /** Screen areas already taken (the example-field labels): names keep clear of them. */
  avoid: readonly Rect[];
  moving: boolean;
}) {
  const hidden = projection.pxPerKm > LABELS_BELOW_PX_PER_KM;
  const placed: Rect[] = [...avoid];
  const labels: { site: Site; x: number; y: number }[] = [];

  if (!hidden) {
    for (const site of SITES) {
      const [x, y] = projection.project([site.lon, site.lat]);
      if (x < 36 || x > size.w - 36 || y < 20 || y > size.h - 20) continue;
      const fontSize = site.core ? 13 : 11.5;
      const w = site.name.length * fontSize * 0.58 + 10;
      for (const [dx, dy] of SHIFTS) {
        const rect = rectAround(x + dx, y + dy, w, fontSize + 8);
        if (placed.some((r) => rectsTouch(r, rect, 2))) continue;
        placed.push(rect);
        labels.push({ site, x: x + dx, y: y + dy });
        break;
      }
    }
  }

  return (
    <g
      textAnchor="middle"
      fontFamily="var(--font-sans)"
      style={{ ...FADE, opacity: moving || hidden ? 0 : 1, paintOrder: "stroke" }}
      stroke="var(--color-paper)"
      strokeWidth={3}
      strokeOpacity={0.75}
      strokeLinejoin="round"
    >
      {labels.map(({ site, x, y }) => (
        <text
          key={site.name}
          x={x}
          y={y}
          dominantBaseline="central"
          fontSize={site.core ? 13 : 11.5}
          fontWeight={site.core ? 600 : 500}
          fill={site.core ? "var(--color-loam-2)" : "var(--color-muted)"}
        >
          {site.name}
        </text>
      ))}
    </g>
  );
}
