// What the welcome map draws where no county shapes are bundled (anywhere outside the six
// counties): the cream of the frame with a faint grid of 1 km squares, centred on the searched
// point. Everything comes from the projection, so the grid is true to the scale bar. Pure SVG.
// Render it inside the map's own <svg viewBox="0 0 width height">.

import { memo } from "react";

import type { Projection } from "@/components/shared/geo/projection";

/** Below this many pixels a kilometre the lines would crowd into a texture: draw no grid. */
const MIN_PX_PER_KM = 12;

/** Upper bound on lines drawn along one axis, so a surprising scale can never flood the SVG. */
const MAX_LINES = 120;

/** x (or y) positions of lines every `step` px that pass through `origin`, within [0, extent]. */
function lineAt(origin: number, step: number, extent: number): number[] {
  const first = Math.ceil(-origin / step);
  const last = Math.floor((extent - origin) / step);
  const out: number[] = [];
  for (let i = first; i <= last && out.length < MAX_LINES; i++) out.push(origin + i * step);
  return out;
}

export const FallbackBase = memo(function FallbackBase({
  projection,
  centre,
}: {
  projection: Projection;
  /** The searched point as [lon, lat]: grid lines run through it, so the point sits on a crossing. */
  centre: readonly [number, number];
}) {
  const { width, height, pxPerKm } = projection;
  if (!(pxPerKm >= MIN_PX_PER_KM)) return null;
  const [cx, cy] = projection.project([centre[0], centre[1]]);
  const xs = lineAt(cx, pxPerKm, width);
  const ys = lineAt(cy, pxPerKm, height);

  return (
    <g aria-hidden="true" stroke="var(--color-loam)" strokeOpacity={0.09} strokeWidth={1} className="transition-opacity duration-200 starting:opacity-0">
      {xs.map((x) => (
        <line key={`x-${x.toFixed(2)}`} x1={x} x2={x} y1={0} y2={height} />
      ))}
      {ys.map((y) => (
        <line key={`y-${y.toFixed(2)}`} x1={0} x2={width} y1={y} y2={y} />
      ))}
    </g>
  );
});
