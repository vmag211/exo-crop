// Crop selector for the When to plant view: one chip per crop in this field's strategies.
// A solid chip has a planting forecast; a dashed chip does not yet (choosing it says so plainly
// instead of reusing another crop's numbers).

import { sameCrop } from "@/components/plant/planting";
import { CROP_STYLES, cropKind, cropLabel } from "@/components/shared/crops";
import { Icon } from "@/components/shared/Icon";

export function CropSelector({
  crops,
  selected,
  forecastCrop,
  onSelect,
}: {
  crops: readonly string[];
  selected: string;
  /** The one crop the field data holds a planting forecast for. */
  forecastCrop: string;
  onSelect: (crop: string) => void;
}) {
  if (crops.length === 0) return null;
  return (
    <div role="group" aria-label="Crop to sow" className="flex items-start gap-4">
      <p aria-hidden="true" className="flex h-10 shrink-0 items-center text-[15px] text-muted">
        Crop to sow
      </p>
      <ul className="flex min-w-0 flex-wrap gap-1.5">
        {crops.map((crop) => {
          const kind = cropKind(crop);
          const isSelected = sameCrop(crop, selected);
          const hasForecast = sameCrop(crop, forecastCrop);
          const tone = isSelected
            ? "border-field-green bg-sage-soft font-medium text-loam"
            : hasForecast
              ? "border-line bg-paper text-loam hover:border-sage hover:bg-sage-soft/60"
              : "border-dashed border-line bg-transparent text-loam-2 hover:border-sage hover:bg-paper";
          return (
            <li key={crop}>
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelect(crop)}
                className={`inline-flex h-10 items-center gap-2 rounded-full! border ps-3 pe-3.5 text-[15px] transition-[background-color,border-color] duration-150 ${tone}`}
              >
                <span
                  aria-hidden="true"
                  className={`size-3.5 rounded-[4px] border border-line ${kind ? CROP_STYLES[kind].fillClass : "bg-oat"}`}
                />
                {cropLabel(crop)}
                {isSelected ? <Icon name="check" size={16} className="text-field-green" /> : null}
                <span className="sr-only">{hasForecast ? ", planting forecast ready" : ", no planting forecast yet"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
