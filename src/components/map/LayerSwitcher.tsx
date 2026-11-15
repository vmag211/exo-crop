// The four map layers as one radio group: Water stress, Erosion risk, Frost-prone, Bare months.
// Native radio inputs, so arrow keys move between layers; each tile previews the layer's colour ramp
// (the same five colours the map and its legend use). A layer whose file is missing stays
// selectable, so the map can say which layer has no data.

import { useId } from "react";

import { RadioMark, TILE_BASE, TILE_IDLE, TILE_SELECTED } from "@/components/map/ChoiceGroup";
import { LAYER_RAMP } from "@/components/map/layerModel";
import { useT } from "@/lib/i18n/client";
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
  const t = useT();
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid grid-cols-2 gap-2">
      {MAP_LAYERS.map((id) => {
        const selected = id === value;
        return (
          <label key={id} className={`${TILE_BASE} flex-col gap-2 ${selected ? TILE_SELECTED : TILE_IDLE}`}>
            <span className="flex items-center gap-2">
              <input type="radio" name={name} value={id} checked={selected} onChange={() => onChange(id)} className="sr-only" />
              <RadioMark selected={selected} />
              <span className={`text-small leading-tight text-loam ${selected ? "font-semibold" : "font-medium"}`}>{t(`map.layer.${id}`)}</span>
            </span>
            <span aria-hidden="true" className="flex h-2 gap-px overflow-hidden rounded-full">
              {LAYER_RAMP[id].map((color, i) => (
                <span key={i} className="flex-1" style={{ background: color }} />
              ))}
            </span>
            {status[id] === "ready" ? null : <span className="text-caption leading-none text-muted">{t("map.noDataYet")}</span>}
          </label>
        );
      })}
    </div>
  );
}
