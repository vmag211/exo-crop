// The labelled points on the welcome map: the example fields (real buttons) and the place the
// grower searched for (a quiet marker). They are HTML laid over the SVG, so the text stays sharp
// and the focus ring is the same as everywhere else in Exo Crop.

import type { Projection } from "@/components/shared/geo/projection";
import type { DemoFields } from "@/components/shared/routes";
import { formatAcres } from "@/components/shared/format";
import type { Rect, Size } from "@/components/welcome/map/view";

const PILL_H = 36;
/** Distance from the pill's end to the centre of its dot. */
const DOT_INSET = 15;

/** The width the pill will take: Red Hat Text at 14 px averages about 7.4 px a letter. */
const pillWidth = (name: string) => Math.round(name.length * 7.6 + 44);

export type DemoPlacement = {
  id: string;
  name: string;
  aria: string;
  x: number;
  y: number;
  side: "right" | "left";
  rect: Rect;
};

/** The gap between an outline and the label that names it. */
const OUTLINE_GAP = 8;

/**
 * Where each example field's point and label go: every example is always drawn. Points outside the
 * frame are left out, and a label turns to the left when it would run off the right edge.
 *
 * `outlineRects` holds, by example id, the screen box of that example's outline once the outline
 * is on the map. The label is then centred below the outline (above it when there is no room
 * below), so the label never covers the shape it names.
 */
export function placeDemoMarkers(
  projection: Projection,
  size: Size,
  demos: DemoFields,
  outlineRects?: ReadonlyMap<string, Rect>,
): DemoPlacement[] {
  const placements: DemoPlacement[] = [];
  for (const demo of demos) {
    const [px, py] = projection.project([demo.lon, demo.lat]);
    if (px < 8 || px > size.w - 8 || py < 8 || py > size.h - 8) continue;
    const w = pillWidth(demo.name);
    const outline = outlineRects?.get(demo.id);

    let x = px;
    let y = py;
    let side: DemoPlacement["side"] = px - DOT_INSET + w <= size.w - 8 ? "right" : "left";
    let rect: Rect =
      side === "right" ? { x: px - DOT_INSET, y: py - PILL_H / 2, w, h: PILL_H } : { x: px + DOT_INSET - w, y: py - PILL_H / 2, w, h: PILL_H };

    if (outline) {
      const left = Math.min(Math.max(outline.x + outline.w / 2 - w / 2, 8), Math.max(8, size.w - 8 - w));
      const below = outline.y + outline.h + OUTLINE_GAP;
      const top = below + PILL_H <= size.h - 8 ? below : Math.max(8, outline.y - OUTLINE_GAP - PILL_H);
      side = "right";
      rect = { x: left, y: top, w, h: PILL_H };
      x = left + DOT_INSET;
      y = top + PILL_H / 2;
    }

    const acres = formatAcres(demo.acres);
    placements.push({
      id: demo.id,
      name: demo.name,
      aria: `Open example field: ${demo.name}, ${demo.rotationLabel.replace(/→/g, "then")}${acres ? `, ${acres}` : ""}`,
      x,
      y,
      side,
      rect,
    });
  }
  return placements;
}

export function DemoMarkers({
  placements,
  onSelectDemo,
}: {
  placements: readonly DemoPlacement[];
  onSelectDemo: (fieldId: string) => void;
}) {
  return (
    <>
      {placements.map((p) => (
        <div key={p.id} className="absolute left-0 top-0" style={{ transform: `translate(${p.x}px, ${p.y}px)` }}>
          <button
            type="button"
            data-map-control
            aria-label={p.aria}
            onClick={() => onSelectDemo(p.id)}
            className={`group absolute top-0 flex -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-line bg-paper text-[14px] font-medium leading-none text-loam shadow-card transition-[background-color,border-color,color] duration-150 hover:border-field-green hover:bg-field-green hover:text-paper focus-visible:rounded-full! ${
              p.side === "right" ? "left-0 -translate-x-[15px] flex-row pl-2.5 pr-3.5" : "right-0 translate-x-[15px] flex-row-reverse pl-3.5 pr-2.5"
            }`}
            style={{ height: PILL_H }}
          >
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-loam transition-colors duration-150 group-hover:bg-paper" />
            {p.name}
          </button>
        </div>
      ))}
    </>
  );
}

/**
 * Where the grower searched. A ring at the point, and (once the map is zoomed there) the address
 * above it, kept inside the frame.
 */
export function FocusMarker({
  x,
  y,
  label,
  showLabel,
  frameWidth,
}: {
  x: number;
  y: number;
  label: string;
  showLabel: boolean;
  frameWidth: number;
}) {
  if (x < -20 || y < -20 || x > frameWidth + 20) return null;
  const half = 150;
  const shift = Math.min(Math.max(x, half), Math.max(half, frameWidth - half)) - x;
  return (
    <div role="img" aria-label={`Your search: ${label}`} className="pointer-events-none absolute left-0 top-0" style={{ transform: `translate(${x}px, ${y}px)` }}>
      <span
        aria-hidden="true"
        className={`absolute left-0 top-0 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[3px] border-loam bg-paper shadow-card ${showLabel ? "size-[22px]" : "size-4"}`}
      >
        <span className="size-1.5 rounded-full bg-loam" />
      </span>
      {showLabel ? (
        <span
          aria-hidden="true"
          title={label}
          className="absolute bottom-4 left-0 max-w-[300px] truncate whitespace-nowrap rounded-full bg-loam px-3 py-1 text-[13px] font-medium leading-snug text-paper shadow-card"
          style={{ transform: `translateX(calc(-50% + ${shift}px))` }}
        >
          {label}
        </span>
      ) : null}
    </div>
  );
}
