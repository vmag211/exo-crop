// A small locator: where a field sits in the six counties. Used in the workspace rail.
// The data has a point and an acreage for each field, not a boundary, so this shows the point.
// A point outside the six counties gets a small note instead of an empty box, so every caller
// draws something: the six-county map is an offline picture of one region, not of the world.

import { CountyBase } from "@/components/shared/geo/CountyBase";
import { makeProjection, SIX_COUNTY_BBOX } from "@/components/shared/geo/projection";
import { formatCoordinates } from "@/components/shared/format";
import { getLocale } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/translate";

// Async Server Component: only the field layout renders it (never import it from a Client Component).
export async function FieldLocator({ lat, lon, label, size = 176 }: { lat: number; lon: number; label: string; size?: number }) {
  const locale = await getLocale();
  const projection = makeProjection(SIX_COUNTY_BBOX, size, size, 6);
  const [x, y] = projection.project([lon, lat]);
  const inside = x >= 0 && x <= size && y >= 0 && y <= size;

  if (!inside) {
    const coordinates = formatCoordinates(lat, lon, locale);
    const fontSize = Math.max(11, Math.min(13, size / 15));
    return (
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={`${label}. ${translate(locale, "shared.locator.outside")}.`} className="block">
        <rect width={size} height={size} fill="var(--color-cream)" />
        <rect
          x={8}
          y={8}
          width={size - 16}
          height={size - 16}
          rx={8}
          fill="none"
          stroke="var(--color-line)"
          strokeWidth={1}
          strokeDasharray="4 4"
        />
        <g aria-hidden="true" transform={`translate(${size / 2 - 12} ${size / 2 - 38})`} fill="none" stroke="var(--color-muted)" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
          {/* The pin glyph from shared/Icon, drawn at 24 px. */}
          <path d="M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.5C5 14.9 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" />
        </g>
        <text
          x={size / 2}
          y={size / 2 + 12}
          textAnchor="middle"
          fill="var(--color-loam-2)"
          fontFamily="var(--font-sans)"
          fontSize={fontSize}
          fontWeight={500}
        >
          {translate(locale, "shared.locator.outside")}
        </text>
        {coordinates ? (
          <text
            x={size / 2}
            y={size / 2 + 12 + fontSize + 6}
            textAnchor="middle"
            fill="var(--color-muted)"
            fontFamily="var(--font-mono)"
            fontSize={fontSize - 1}
          >
            {coordinates}
          </text>
        ) : null}
      </svg>
    );
  }

  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={label} className="block">
      <CountyBase projection={projection} labels={false} />
      <circle cx={x} cy={y} r={10} fill="var(--color-teal)" fillOpacity={0.16} />
      <circle cx={x} cy={y} r={4.5} fill="var(--color-teal)" stroke="var(--color-paper)" strokeWidth={2} />
    </svg>
  );
}
