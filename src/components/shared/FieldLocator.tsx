// A small locator: where a field sits in the six counties. Used in the workspace rail.
// The data has a point and an acreage for each field, not a boundary, so this shows the point.

import { CountyBase } from "@/components/shared/geo/CountyBase";
import { makeProjection, SIX_COUNTY_BBOX } from "@/components/shared/geo/projection";

export function FieldLocator({ lat, lon, label, size = 176 }: { lat: number; lon: number; label: string; size?: number }) {
  const projection = makeProjection(SIX_COUNTY_BBOX, size, size, 6);
  const [x, y] = projection.project([lon, lat]);
  const inside = x >= 0 && x <= size && y >= 0 && y <= size;
  if (!inside) return null;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={label} className="block">
      <CountyBase projection={projection} labels={false} />
      <circle cx={x} cy={y} r={9} fill="var(--color-field-green)" fillOpacity={0.18} />
      <circle cx={x} cy={y} r={4} fill="var(--color-field-green)" stroke="var(--color-paper)" strokeWidth={1.5} />
    </svg>
  );
}
