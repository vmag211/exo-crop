// A schematic locator of Central America for the /honduras hero: land as a grid of dots, Honduras
// in sage, a graticule every five degrees, and a white pin on the field point. Drawn inline from
// centralAmerica.ts, so it needs no network and no image file. Server-safe.
// Colours are tokens only; it is made for a dark teal section (the hero).

import { DOTS, FRAME, MERIDIANS, PARALLELS, VIEW_H, VIEW_W, toX, toY } from "@/components/honduras/centralAmerica";
import { getT } from "@/lib/i18n/server";

export async function CentralAmericaLocator({
  lat,
  lon,
  pinLabel,
  description,
}: {
  lat: number;
  lon: number;
  /** Short name next to the pin ("Choluteca"). */
  pinLabel: string;
  /** Alt text for the whole picture. */
  description: string;
}) {
  const t = await getT();
  const onMap = Number.isFinite(lat) && Number.isFinite(lon) && lon > FRAME.west && lon < FRAME.east && lat > FRAME.south && lat < FRAME.north;
  const px = toX(lon);
  const py = toY(lat);
  // The label sits to the right of the pin unless there is no room, then to the left.
  const labelOnRight = px < VIEW_W - 110;

  return (
    <svg
      role="img"
      aria-label={description}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className="block h-auto w-full"
      preserveAspectRatio="xMidYMid meet"
    >
      {/* Graticule: a line every five degrees, labelled in mono. */}
      <g className="stroke-paper/15" strokeWidth={1}>
        {MERIDIANS.map((m) => (
          <line key={`m${m}`} x1={toX(m)} x2={toX(m)} y1={0} y2={VIEW_H} />
        ))}
        {PARALLELS.map((p) => (
          <line key={`p${p}`} x1={0} x2={VIEW_W} y1={toY(p)} y2={toY(p)} />
        ))}
      </g>

      {/* Land: a dot for every 0.4 degrees, Honduras brighter and larger. */}
      <g>
        {DOTS.map((d) => (
          <circle
            key={`${d.x.toFixed(1)}-${d.y.toFixed(1)}`}
            cx={d.x}
            cy={d.y}
            r={d.honduras ? 2.6 : 1.8}
            className={d.honduras ? "fill-sage" : "fill-paper/35"}
          />
        ))}
      </g>

      {/* Graticule labels, drawn over the land dots with a teal-deep halo (the pin label's pattern) so they stay readable. */}
      <g
        className="fill-paper/60 stroke-teal-deep font-mono"
        strokeWidth={3}
        style={{ paintOrder: "stroke" }}
        fontSize={11.5}
        letterSpacing="0.05em"
        aria-hidden="true"
      >
        {MERIDIANS.map((m) => (
          <text key={`ml${m}`} x={toX(m) + 5} y={15}>
            {Math.abs(m)}° {t("honduras.locator.west")}
          </text>
        ))}
        {PARALLELS.map((p) => (
          <text key={`pl${p}`} x={6} y={toY(p) - 6}>
            {p}° {t("honduras.locator.north")}
          </text>
        ))}
      </g>

      {/* Sea names and the country, in mono capitals. */}
      <g className="fill-paper/50 font-mono" fontSize={10.5} letterSpacing="0.12em" aria-hidden="true">
        <text x={toX(-82.2)} y={toY(17.4)}>
          {t("honduras.locator.caribbean")}
        </text>
        <text x={toX(-92)} y={toY(8.6)}>
          {t("honduras.locator.pacific")}
        </text>
      </g>
      <text
        x={toX(-86.6)}
        y={toY(16.75)}
        className="fill-sage font-mono"
        fontSize={12.5}
        letterSpacing="0.14em"
        aria-hidden="true"
      >
        {t("honduras.locator.honduras")}
      </text>

      {/* The field point. */}
      {onMap ? (
        <g aria-hidden="true">
          <circle cx={px} cy={py} r={14} className="fill-paper/15" />
          <circle cx={px} cy={py} r={7} className="fill-paper" />
          <circle cx={px} cy={py} r={3} className="fill-teal-deep" />
          <text
            x={labelOnRight ? px + 17 : px - 17}
            y={py + 22}
            textAnchor={labelOnRight ? "start" : "end"}
            className="fill-paper stroke-teal-deep font-mono"
            style={{ paintOrder: "stroke" }}
            strokeWidth={3.5}
            fontSize={13.5}
            letterSpacing="0.03em"
          >
            {pinLabel}
          </text>
        </g>
      ) : null}
    </svg>
  );
}
