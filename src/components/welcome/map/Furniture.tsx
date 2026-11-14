// The small things around the welcome map: the scale bar, the tags in the corners, and the slot
// for the calm notes (loading, or "no outlines here"). Plain HTML on top of the SVG.

import type { ReactNode } from "react";

import { Icon } from "@/components/shared/Icon";
import type { ScaleBar as ScaleBarSize } from "@/components/welcome/map/view";

/** The scale bar: a round number of miles (kilometres beside it), drawn at the map's own scale. */
export function ScaleBar({ bar, moving }: { bar: ScaleBarSize; moving: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute bottom-4 left-4 rounded-control border border-line bg-paper/90 px-3 py-2 transition-opacity duration-150"
      style={{ opacity: moving ? 0 : 1 }}
    >
      <p className="figure text-[12px] leading-none text-loam-2">
        {bar.miles} <span className="text-muted">({bar.km})</span>
      </p>
      <div className="mt-1.5 h-1.5 border-x border-b border-loam-2" style={{ width: bar.px }} />
    </div>
  );
}

/** A quiet label in the top-left corner (the view's name, or "Sample outlines"). */
export function MapTag({ icon, children }: { icon?: "layers" | "map"; children: ReactNode }) {
  return (
    <p className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper/90 px-3 py-1 text-[14px] font-medium leading-snug text-loam-2">
      {icon ? <Icon name={icon} size={16} /> : null}
      {children}
    </p>
  );
}

/**
 * Where a note sits: bottom centre, never in the way of the example fields' points. It sits above
 * the scale bar (about 45 px tall, 16 px up) so the two cannot overlap at any width.
 */
export function MapNote({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none absolute inset-x-4 bottom-20 flex justify-center">
      <div className="max-w-sm">{children}</div>
    </div>
  );
}
