// The four map layers as one radio group: Water stress, Erosion risk, Frost-prone, Bare months.
// Native radio inputs, so arrow keys move between layers; each tile previews its colour ramp.
// A layer whose file is missing stays selectable, so the map can say which layer has no data.

import { useId } from "react";

import { LAYER_LABEL, LAYER_RAMP } from "@/components/map/layerModel";
import { MAP_LAYERS, type MapLayerId } from "@/lib/types";

export type LayerStatus = "ready" | "missing" | "unreadable";

export function LayerSwitcher({
  value,
  onChange,
  status,
  labelledBy,
}: {
  value: MapLayerId;
  onChange: (id: MapLayerId) => void;
  status: Record<MapLayerId, LayerStatus>;
  /** id of the visible heading that names the group. */
  labelledBy: string;
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid grid-cols-2 gap-2">
      {MAP_LAYERS.map((id) => {
        const selected = id === value;
        return (
          <label
            key={id}
            className={`flex cursor-pointer flex-col gap-2 rounded-control border px-3 py-2.5 transition-[background-color,border-color] duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-field-green ${
              selected ? "border-field-green bg-sage-soft" : "border-line bg-paper hover:border-sage hover:bg-sage-soft/50"
            }`}
          >
            <span className="flex items-center gap-2">
              <input type="radio" name={name} value={id} checked={selected} onChange={() => onChange(id)} className="sr-only" />
              {/* Drawn with borders, not fills, so the mark survives forced-colours mode. */}
              <span
                aria-hidden="true"
                className={`grid size-[18px] shrink-0 place-items-center rounded-full border-[1.5px] bg-paper transition-[border-color] duration-150 ${
                  selected ? "border-field-green" : "border-muted"
                }`}
              >
                <span
                  className={`rounded-full border-[4.5px] border-field-green transition-[scale,opacity] duration-150 ease-out motion-reduce:transition-none ${
                    selected ? "scale-100 opacity-100" : "scale-50 opacity-0"
                  }`}
                />
              </span>
              <span className="text-[15px] font-medium leading-tight text-loam">{LAYER_LABEL[id]}</span>
            </span>
            <span aria-hidden="true" className="flex h-1.5 gap-px overflow-hidden rounded-full">
              {LAYER_RAMP[id].map((color) => (
                <span key={color} className="flex-1" style={{ background: color }} />
              ))}
            </span>
            {status[id] === "ready" ? null : <span className="text-[12px] leading-none text-muted">No data yet</span>}
          </label>
        );
      })}
    </div>
  );
}
