// A crop colour chip with its name, and the legend built from it. The colours are the fixed
// crop-* tokens (bare soil is the hatch, a cover crop the fine stripe), so a swatch always matches
// the season bars and the crop strip it explains.

import { CROP_KIND_ORDER, CROP_STYLES, type CropKind } from "@/components/shared/crops";

export function CropSwatch({ kind, label, className = "" }: { kind: CropKind; label?: string; className?: string }) {
  const style = CROP_STYLES[kind];
  return (
    <span className={`inline-flex items-center gap-2 text-caption text-loam-2 ${className}`}>
      <span aria-hidden="true" className={`size-3.5 shrink-0 rounded-[4px] border border-loam/20 ${style.fillClass}`} />
      {label ?? style.family}
    </span>
  );
}

/** Legend for the kinds that appear (pass the kinds in use; order is fixed). */
export function CropLegend({ kinds, className = "" }: { kinds: readonly CropKind[]; className?: string }) {
  const present = CROP_KIND_ORDER.filter((k) => kinds.includes(k));
  if (present.length === 0) return null;
  return (
    <ul role="list" className={`m-0 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0 ${className}`}>
      {present.map((k) => (
        <li key={k}>
          <CropSwatch kind={k} />
        </li>
      ))}
    </ul>
  );
}
