// The shared base layer for every Exo Crop map: neighbouring counties as quiet context (hairlines
// on the page), the six counties as white paper with a sage edge, labels in muted ink. Pure SVG,
// works on the server and offline.
// Render it inside your own <svg viewBox={`0 0 ${projection.width} ${projection.height}`}>.

import { CONTEXT_COUNTIES, CORE_COUNTIES } from "@/components/shared/geo/counties";
import type { Projection } from "@/components/shared/geo/projection";

function centroid(rings: readonly (readonly number[])[][]): [number, number] {
  const ring = rings[0];
  let x = 0;
  let y = 0;
  for (const p of ring) {
    x += p[0];
    y += p[1];
  }
  return [x / ring.length, y / ring.length];
}

export function CountyBase({
  projection,
  labels = true,
  fill = "var(--color-paper)",
}: {
  projection: Projection;
  labels?: boolean;
  /** Fill for the six counties; pass "none" when a data layer is drawn underneath. */
  fill?: string;
}) {
  return (
    <g>
      <g fill="none" stroke="var(--color-line)" strokeWidth={0.9} strokeLinejoin="round">
        {CONTEXT_COUNTIES.map((c) => (
          <path key={c.name} d={projection.path(c.rings)} />
        ))}
      </g>
      <g fill={fill} stroke="var(--color-sage)" strokeWidth={1.1} strokeLinejoin="round">
        {CORE_COUNTIES.map((c) => (
          <path key={c.name} d={projection.path(c.rings)} />
        ))}
      </g>
      {labels ? (
        <g
          fill="var(--color-muted)"
          fontFamily="var(--font-sans)"
          fontSize={12}
          fontWeight={500}
          textAnchor="middle"
          style={{ paintOrder: "stroke" }}
          stroke="var(--color-paper)"
          strokeWidth={3}
          strokeOpacity={0.8}
        >
          {CORE_COUNTIES.map((c) => {
            const [x, y] = projection.project(centroid(c.rings));
            return (
              <text key={c.name} x={x} y={y}>
                {c.name}
              </text>
            );
          })}
        </g>
      ) : null}
    </g>
  );
}
