"use client";

// The nearby field outlines on the zoomed map: the shapes you can hover, tab to and pick, the
// small card that says what a field is, and the "Selected field" label.
//
// Keyboard: the outlines are one tab stop (a roving tabindex); the arrow keys move to the closest
// outline in that direction, Enter or Space picks, Escape (handled by the map) clears. A real
// field-lookup can return hundreds of outlines, so tabbing through each one would be hopeless.

import { memo, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

import { CropSwatch } from "@/components/shared/CropSwatch";
import { Icon } from "@/components/shared/Icon";
import { neighbour, type Direction, type FieldInfo, type Shape } from "@/components/welcome/map/nearby";
import type { Size } from "@/components/welcome/map/view";
import { useT } from "@/lib/i18n/client";

const ARROWS: Record<string, Direction | undefined> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
};

// Colours are tokens only; tints are token mixes.
const FILL = "color-mix(in srgb, var(--color-paper) 58%, transparent)";
const FILL_HOVER = "color-mix(in srgb, var(--color-sage) 38%, transparent)";
const FILL_SELECTED = "color-mix(in srgb, var(--color-teal) 16%, transparent)";

// The outlines themselves. Memoised: hovering changes only the highlight layer, so the (possibly
// hundreds of) paths are not compared again on every pointer move.
const ShapePaths = memo(function ShapePaths({
  shapes,
  tabStopId,
  selectedId,
  onPick,
  onHover,
  onFocusShape,
  onBlurShape,
}: {
  shapes: readonly Shape[];
  tabStopId: string | null;
  selectedId: string | null;
  onPick: (id: string) => void;
  onHover: (id: string | null) => void;
  onFocusShape: (id: string, visible: boolean) => void;
  onBlurShape: () => void;
}) {
  return (
    <g className="pointer-events-auto transition-opacity duration-200 starting:opacity-0">
      {shapes.map((s) => (
        <path
          key={s.id}
          d={s.d}
          data-shape-id={s.id}
          data-map-control
          role="button"
          tabIndex={s.id === tabStopId ? 0 : -1}
          aria-label={s.summary}
          aria-pressed={s.id === selectedId}
          fillRule="evenodd"
          strokeLinejoin="round"
          // The ring for keyboard focus is drawn in the highlight layer (a stroke that cannot be
          // mistaken for "selected"), so the browser's box outline around the shape's bounds is off.
          style={{ fill: FILL, stroke: "var(--color-loam-2)", strokeWidth: 1.25, cursor: "pointer", outline: "none" }}
          onPointerEnter={() => onHover(s.id)}
          onPointerLeave={() => onHover(null)}
          onClick={() => onPick(s.id)}
          onFocus={(event) => onFocusShape(s.id, event.currentTarget.matches(":focus-visible"))}
          onBlur={onBlurShape}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onPick(s.id);
            }
          }}
        />
      ))}
    </g>
  );
});

export function OutlineLayer({
  shapes,
  size,
  tabStopId,
  selectedId,
  hoverId,
  focusId,
  describedBy,
  onPick,
  onHover,
  onFocusShape,
  onBlurShape,
}: {
  shapes: readonly Shape[];
  size: Size;
  /** The one outline that is in the tab order. */
  tabStopId: string | null;
  selectedId: string | null;
  hoverId: string | null;
  /** Set only while an outline has keyboard focus. */
  focusId: string | null;
  /** Id of the visually hidden line that explains the keys. */
  describedBy: string;
  onPick: (id: string) => void;
  onHover: (id: string | null) => void;
  /** `visible` is true for keyboard focus, false for a mouse click. */
  onFocusShape: (id: string, visible: boolean) => void;
  onBlurShape: () => void;
}) {
  const t = useT();
  const byId = new Map(shapes.map((s) => [s.id, s]));
  const hovered = hoverId ? byId.get(hoverId) : undefined;
  const selected = selectedId ? byId.get(selectedId) : undefined;
  const focused = focusId ? byId.get(focusId) : undefined;

  const move = (event: KeyboardEvent<SVGSVGElement>) => {
    const direction = ARROWS[event.key];
    const id = (event.target as Element).getAttribute("data-shape-id");
    if (!direction || !id) return;
    event.preventDefault();
    const next = neighbour(shapes, id, direction);
    if (!next) return;
    for (const path of event.currentTarget.querySelectorAll<SVGPathElement>("path[data-shape-id]")) {
      if (path.dataset.shapeId === next) {
        path.focus();
        break;
      }
    }
  };

  return (
    <svg
      role="group"
      aria-label={t("welcome.outline.layerLabel")}
      aria-describedby={describedBy}
      className="pointer-events-none absolute inset-0 size-full"
      viewBox={`0 0 ${size.w} ${size.h}`}
      preserveAspectRatio="xMidYMid slice"
      onKeyDown={move}
    >
      <ShapePaths
        shapes={shapes}
        tabStopId={tabStopId}
        selectedId={selectedId}
        onPick={onPick}
        onHover={onHover}
        onFocusShape={onFocusShape}
        onBlurShape={onBlurShape}
      />

      {/* Highlights sit on top of every outline so a shared edge never hides them. */}
      <g fill="none" strokeLinejoin="round" pointerEvents="none">
        {hovered && hovered.id !== selectedId ? (
          <path d={hovered.d} fillRule="evenodd" style={{ fill: FILL_HOVER, stroke: "var(--color-loam)", strokeWidth: 2 }} />
        ) : null}
        {selected ? (
          <path d={selected.d} fillRule="evenodd" style={{ fill: FILL_SELECTED, stroke: "var(--color-teal)", strokeWidth: 3.5 }} />
        ) : null}
        {focused ? (
          <>
            <path d={focused.d} fillRule="evenodd" style={{ stroke: "var(--color-paper)", strokeWidth: 8 }} />
            <path d={focused.d} fillRule="evenodd" style={{ stroke: "var(--color-loam)", strokeWidth: 3 }} />
          </>
        ) : null}
      </g>
    </svg>
  );
}

// ---------------------------------------------------------------------------

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

const CARD_W = 236;
/** The distance kept between the card and the edge of the frame, and between the card and its outline. */
const CARD_EDGE = 8;
const CARD_GAP = 10;
/** Used for the card's height until it has been measured (the tallest card is about this high). */
const CARD_H_GUESS = 240;

/** What a field is, beside its outline: size, county and (only when the route gave it) last year's crop. */
export function OutlineCard({
  shape,
  info,
  selected,
  exampleName,
  frame,
}: {
  shape: Shape;
  info: FieldInfo;
  selected: boolean;
  /** Set when this outline is one of the example fields. */
  exampleName?: string;
  frame: Size;
}) {
  const t = useT();
  // The card's real height depends on what it says, so it is measured (before the browser paints)
  // and the card goes on whichever side of the outline has room for all of it.
  const cardRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(CARD_H_GUESS);
  useLayoutEffect(() => {
    const measured = cardRef.current?.offsetHeight;
    if (measured) setHeight((old) => (old === measured ? old : measured));
  }, [shape.id, info, selected, exampleName]);

  const spaceAbove = shape.rect.y - CARD_GAP - CARD_EDGE;
  const spaceBelow = frame.h - CARD_EDGE - (shape.rect.y + shape.rect.h + CARD_GAP);
  const above = spaceAbove >= height || (spaceBelow < height && spaceAbove > spaceBelow);
  const x = clamp(shape.rect.x + shape.rect.w / 2, CARD_W / 2 + CARD_EDGE, frame.w - CARD_W / 2 - CARD_EDGE);
  const top = clamp(above ? shape.rect.y - CARD_GAP - height : shape.rect.y + shape.rect.h + CARD_GAP, CARD_EDGE, frame.h - height - CARD_EDGE);
  return (
    <div aria-hidden="true" className="pointer-events-none absolute left-0 top-0 z-20" style={{ transform: `translate(${x}px, ${top}px)` }}>
      <div
        ref={cardRef}
        className="-translate-x-1/2 rounded-control border border-line bg-paper px-3.5 py-3 shadow-lift transition-opacity duration-150 starting:opacity-0"
        style={{ width: CARD_W }}
      >
        {selected ? (
          <p className="mb-1 flex items-center gap-1.5 text-[13px] font-medium text-teal">
            <Icon name="check" size={16} />
            {t("welcome.outline.selected")}
          </p>
        ) : null}
        {exampleName ? <p className="mb-0.5 text-[13px] text-muted">{t("welcome.outline.example", { name: exampleName })}</p> : null}
        <p className="font-display text-[19px] font-semibold leading-tight text-loam">
          {info.acres ? (
            <>
              <span className="figure">{info.acres}</span> {t("welcome.outline.acresWord")}
            </>
          ) : (
            t("welcome.outline.noSize")
          )}
        </p>
        {info.county ? <p className="mt-0.5 text-[14px] text-loam-2">{info.county}</p> : null}
        {info.sample ? <p className="mt-1 text-[13px] text-muted">{t("welcome.outline.sampleApprox")}</p> : null}
        {info.crop ? (
          <div className="mt-2 border-t border-line pt-2">
            <p className="text-[13px] text-muted">
              {t("welcome.outline.cropIn")} <span className="figure">{info.crop.year}</span>
            </p>
            <ul className="mt-1 flex flex-col gap-1">
              {info.crop.parts.map((part) => (
                <li key={part.text}>
                  {part.kind ? <CropSwatch kind={part.kind} label={part.text} className="text-[14px]! text-loam!" /> : <span className="text-[14px] text-loam">{part.text}</span>}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {info.idText ? (
          <p className="figure mt-2 text-[12px] text-muted">
            {t("welcome.outline.idText", { id: info.idText })}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** The word label on the selected outline, so "selected" never rests on the green line alone. */
export function SelectedLabel({ shape, frame }: { shape: Shape; frame: Size }) {
  const t = useT();
  const above = shape.rect.y > 44;
  const x = clamp(shape.rect.x + shape.rect.w / 2, 72, frame.w - 72);
  const y = above ? shape.rect.y - 8 : shape.rect.y + shape.rect.h + 8;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute left-0 top-0" style={{ transform: `translate(${x}px, ${y}px)` }}>
      <span
        className={`absolute left-0 inline-flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-teal px-3 py-1 text-[13px] font-medium leading-snug text-paper shadow-card ${
          above ? "bottom-0" : "top-0"
        }`}
      >
        <Icon name="check" size={16} />
        {t("welcome.outline.selected")}
      </span>
    </div>
  );
}
