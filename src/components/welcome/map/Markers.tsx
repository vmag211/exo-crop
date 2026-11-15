// The labelled points on the welcome map: the example fields (real buttons) and the place the
// grower searched for (a quiet marker). They are HTML laid over the SVG, so the text stays sharp
// and the focus ring is the same as everywhere else in Exo Crop.

import type { Projection } from "@/components/shared/geo/projection";
import type { DemoFields } from "@/components/shared/routes";
import { formatAcres } from "@/components/shared/format";
import { rectsTouch, type Rect, type Size } from "@/components/welcome/map/view";
import { useT } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/locales";
import { makeT, type TFunction } from "@/lib/i18n/translate";

const PILL_H = 36;
/** A point whose label would cover another example's label is drawn as a bare dot this big. */
const DOT_SIZE = 24;
/** Distance from the pill's end to the centre of its dot. */
const DOT_INSET = 15;

/** The width the pill will take: Geist at 14 px averages about 7.6 px a letter. */
const pillWidth = (name: string) => Math.round(name.length * 7.6 + 44);

export type DemoPlacement = {
  id: string;
  name: string;
  aria: string;
  x: number;
  y: number;
  side: "right" | "left";
  rect: Rect;
  /** True when the label had no room: the point is a bare dot (the name stays its accessible name and tooltip). */
  compact: boolean;
};

/** The gap between an outline and the label that names it. */
const OUTLINE_GAP = 8;

/**
 * Where each example field's point and label go. Points outside the frame are left out, and a label
 * turns to the left when it would run off the right edge. With many examples in view the first ones
 * keep their labels and any later one that would overlap them becomes a bare dot, so labels never
 * pile up; every example stays a button.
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
  t: TFunction = makeT("en"),
  locale: Locale = "en",
): DemoPlacement[] {
  const placements: DemoPlacement[] = [];
  const labelled: Rect[] = [];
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

    // A label beside an outline is never squeezed: it sits next to the shape it names.
    // On a narrow map a label may fit on neither side (it would be cut off at the left edge): a bare dot then.
    const compact = !outline && (rect.x < 8 || labelled.some((taken) => rectsTouch(taken, rect, 4)));
    if (compact) rect = { x: px - DOT_SIZE / 2, y: py - DOT_SIZE / 2, w: DOT_SIZE, h: DOT_SIZE };
    else labelled.push(rect);

    const acres = formatAcres(demo.acres, locale);
    placements.push({
      id: demo.id,
      name: demo.name,
      aria: t("welcome.marker.choose", {
        name: demo.name,
        rotation: `${demo.rotationLabel.replace(/→/g, t("welcome.examples.thenShort").trim())}${acres ? `, ${acres}` : ""}`,
      }),
      x,
      y,
      side,
      rect,
      compact,
    });
  }
  return placements;
}

// Choosing an example only selects it (the bar under the map says which, and its button opens it),
// so the chosen point keeps the filled look a hovered one has: teal fill, white text, white dot.
// Class names are written out in full so Tailwind's scanner finds them.
const PILL_IDLE = "border-line bg-paper text-loam hover:border-teal hover:bg-teal hover:text-paper";
const PILL_CHOSEN = "border-teal bg-teal text-paper";
const DOT_IDLE = "bg-loam group-hover:bg-paper";
const DOT_CHOSEN = "bg-paper";

export function DemoMarkers({
  placements,
  selectedDemoId,
  onSelectDemo,
}: {
  placements: readonly DemoPlacement[];
  /** The example field that is chosen (see FindField's selection), if any. */
  selectedDemoId?: string;
  onSelectDemo: (fieldId: string) => void;
}) {
  return (
    <>
      {placements.map((p) => {
        const selected = p.id === selectedDemoId;
        return (
          <div key={p.id} className="absolute left-0 top-0" style={{ transform: `translate(${p.x}px, ${p.y}px)` }}>
            {p.compact ? (
              <button
                type="button"
                data-map-control
                aria-label={p.aria}
                aria-pressed={selected}
                title={p.name}
                onClick={() => onSelectDemo(p.id)}
                className={`group absolute left-0 top-0 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border shadow-card pointer-coarse:before:absolute pointer-coarse:before:-inset-2.5 pointer-coarse:before:rounded-full pointer-coarse:before:content-[''] transition-[background-color,border-color] duration-150 focus-visible:rounded-full! ${
                  selected ? PILL_CHOSEN : "border-line bg-paper hover:border-teal hover:bg-teal"
                }`}
                style={{ width: DOT_SIZE, height: DOT_SIZE }}
              >
                <span aria-hidden="true" className={`size-2.5 rounded-full transition-colors duration-150 ${selected ? DOT_CHOSEN : DOT_IDLE}`} />
              </button>
            ) : (
              <button
                type="button"
                data-map-control
                aria-label={p.aria}
                aria-pressed={selected}
                onClick={() => onSelectDemo(p.id)}
                className={`group absolute top-0 flex -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-full border text-[14px] font-medium leading-none shadow-card transition-[background-color,border-color,color] duration-150 focus-visible:rounded-full! ${
                  selected ? PILL_CHOSEN : PILL_IDLE
                } ${p.side === "right" ? "left-0 -translate-x-[15px] flex-row pl-2.5 pr-3.5" : "right-0 translate-x-[15px] flex-row-reverse pl-3.5 pr-2.5"}`}
                style={{ height: PILL_H }}
              >
                <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full transition-colors duration-150 ${selected ? DOT_CHOSEN : DOT_IDLE}`} />
                {p.name}
              </button>
            )}
          </div>
        );
      })}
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
  const t = useT();
  if (x < -20 || y < -20 || x > frameWidth + 20) return null;
  const half = 150;
  const shift = Math.min(Math.max(x, half), Math.max(half, frameWidth - half)) - x;
  return (
    <div role="img" aria-label={t("welcome.marker.yourSearch", { label })} className="pointer-events-none absolute left-0 top-0" style={{ transform: `translate(${x}px, ${y}px)` }}>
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
