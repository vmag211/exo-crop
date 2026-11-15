// Crop selector for the plant view: one chip per crop the field data holds a planting forecast for.
// The data has one forecast per field, so usually there is a single chip: then it is a plain label,
// not a control, and says so. Crops from the rotations that have no forecast are not offered here,
// because their sowing days would have to be made up.

import { sameCrop } from "@/components/plant/planting";
import { CROP_STYLES, cropKind, cropLabel } from "@/components/shared/crops";
import { Icon } from "@/components/shared/Icon";

function Swatch({ crop }: { crop: string }) {
  const kind = cropKind(crop);
  return (
    <span
      aria-hidden="true"
      className={`size-3.5 rounded-[4px] border border-line ${kind ? CROP_STYLES[kind].fillClass : "bg-cream"}`}
    />
  );
}

export function CropSelector({
  crops,
  selected,
  onSelect,
}: {
  /** Crops with a planting forecast in the field data. */
  crops: readonly string[];
  selected: string;
  onSelect: (crop: string) => void;
}) {
  if (crops.length === 0) return null;

  // One crop: nothing to choose, so show it as a label with the reason.
  if (crops.length === 1) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <p className="font-mono text-eyebrow uppercase text-muted">Crop to sow</p>
        <span className="inline-flex h-9 items-center gap-2 rounded-full border border-teal bg-teal-soft ps-3 pe-3.5 text-[15px] font-medium text-loam">
          <Swatch crop={crops[0]} />
          {cropLabel(crops[0])}
        </span>
        <p className="text-caption text-muted">The field data holds a planting forecast for this crop only.</p>
      </div>
    );
  }

  return (
    <div role="group" aria-label="Crop to sow" className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <p aria-hidden="true" className="font-mono text-eyebrow uppercase text-muted">
        Crop to sow
      </p>
      <ul className="flex min-w-0 flex-wrap gap-1.5">
        {crops.map((crop) => {
          const isSelected = sameCrop(crop, selected);
          const tone = isSelected
            ? "border-teal bg-teal-soft font-medium text-loam"
            : "border-line bg-paper text-loam hover:border-sage hover:bg-teal-soft/60";
          return (
            <li key={crop}>
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelect(crop)}
                className={`inline-flex h-9 items-center gap-2 rounded-full border ps-3 pe-3.5 text-[15px] transition-[background-color,border-color] duration-150 ${tone}`}
              >
                <Swatch crop={crop} />
                {cropLabel(crop)}
                {isSelected ? <Icon name="check" size={16} className="text-teal" /> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
