// The six-county layer map: one square per grid cell on the layer's 5-step scale, county outlines
// drawn over the data, your field and the other example fields marked in the margins.
// Hand-built SVG on the shared projection: no map library, no online tiles, works offline.
//
// Keyboard: the grid is one tab stop. Arrow keys move between cells (Home and End jump along a
// row, Escape lets go); the focused or hovered cell shows its value in a small card.
// Imported by MapView (a client component), so this runs on the client.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

import {
  type Cell,
  type ParsedLayer,
  formatLatLon,
  formatValue,
  stepIndexOf,
  unitAfter,
  valueWithUnit,
} from "@/components/map/layerModel";
import { CountyBase } from "@/components/shared/geo/CountyBase";
import { CORE_COUNTIES } from "@/components/shared/geo/counties";
import { makeProjection, SIX_COUNTY_BBOX } from "@/components/shared/geo/projection";
import { Icon } from "@/components/shared/Icon";
import { useLocale, useT } from "@/lib/i18n/client";

const MAP_W = 640;
const MAP_H = 520;
const PROJECTION = makeProjection(SIX_COUNTY_BBOX, MAP_W, MAP_H, 12);

/** Gap between the grid and a field label in the margin, and between two labels on one side. */
const LABEL_GAP = 14;
const LABEL_SPACING = 58;
const DOT_RADIUS = 9;
const SCALE_BAR_KM = 20;

type Box = { x: number; y: number; w: number; h: number };

/** Area centroid of a ring: a steadier label point than the average of its corners. */
function areaCentroid(ring: readonly (readonly number[])[]): [number, number] {
  let twiceArea = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const cross = a[0] * b[1] - b[0] * a[1];
    twiceArea += cross;
    cx += (a[0] + b[0]) * cross;
    cy += (a[1] + b[1]) * cross;
  }
  if (twiceArea === 0) return [ring[0][0], ring[0][1]];
  return [cx / (3 * twiceArea), cy / (3 * twiceArea)];
}

const COUNTIES = CORE_COUNTIES.map((county) => {
  const [x, y] = PROJECTION.project(areaCentroid(county.rings[0]));
  return { name: county.name, d: PROJECTION.path(county.rings), x, y };
});

// South of the state line there are no bundled outlines; a quiet label says why that corner is blank.
const SOUTH_CAROLINA = PROJECTION.project([-81.33, 34.93]);

export type MapPoint = { id: string; name: string; lat: number; lon: number };
export type LinkedMapPoint = MapPoint & { href: string };

/** True when a point falls inside the drawn map. */
export function isOnMap(lat: number, lon: number): boolean {
  const [x, y] = PROJECTION.project([lon, lat]);
  return x >= 0 && x <= MAP_W && y >= 0 && y <= MAP_H;
}

type Marker = {
  id: string;
  name: string;
  x: number;
  y: number;
  current: boolean;
  href: string | null;
  side: "left" | "right";
  /** Where the label starts (right side) or ends (left side), in map units. */
  anchorX: number;
  labelY: number;
  /** Where the leader line leaves the grid. */
  edgeX: number;
};

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

/** Put each field's label in the nearer side margin, joined to its point by a thin leader line. */
function layoutMarkers(field: MapPoint, others: readonly LinkedMapPoint[], grid: Box): Marker[] {
  const gridRight = grid.x + grid.w;
  const points = [{ ...field, current: true, href: null as string | null }, ...others.map((o) => ({ ...o, current: false, href: o.href as string | null }))];
  const markers: Marker[] = [];
  for (const p of points) {
    const [x, y] = PROJECTION.project([p.lon, p.lat]);
    if (x < 0 || x > MAP_W || y < 0 || y > MAP_H) continue;
    const side = x - grid.x <= gridRight - x ? "left" : "right";
    const edgeX = side === "left" ? Math.min(grid.x, x - DOT_RADIUS) : Math.max(gridRight, x + DOT_RADIUS);
    const anchorX = side === "left" ? edgeX - LABEL_GAP : edgeX + LABEL_GAP;
    markers.push({ id: p.id, name: p.name, x, y, current: p.current, href: p.href, side, anchorX, labelY: y, edgeX });
  }
  for (const side of ["left", "right"] as const) {
    const column = markers.filter((m) => m.side === side).sort((a, b) => a.y - b.y);
    for (let i = 1; i < column.length; i++) {
      column[i].labelY = Math.max(column[i].labelY, column[i - 1].labelY + LABEL_SPACING);
    }
  }
  for (const m of markers) m.labelY = clamp(m.labelY, 32, MAP_H - 32);
  return markers;
}

function leaderPath(m: Marker): string {
  const dir = m.side === "left" ? -1 : 1;
  const start = m.x + dir * DOT_RADIUS;
  const end = m.anchorX - dir * 5;
  return `M${start.toFixed(1)} ${m.y.toFixed(1)}L${m.edgeX.toFixed(1)} ${m.y.toFixed(1)}L${end.toFixed(1)} ${m.labelY.toFixed(1)}`;
}

/** County names at their centroids, moved up or down where a field point or its leader is in the way. */
function placeCountyLabels(markers: readonly Marker[]) {
  const obstacles: Box[] = [];
  for (const m of markers) {
    obstacles.push({ x: m.x - 12, y: m.y - 12, w: 24, h: 24 });
    obstacles.push({ x: Math.min(m.x, m.edgeX), y: m.y - 4, w: Math.abs(m.x - m.edgeX), h: 8 });
  }
  return COUNTIES.map((county) => {
    const w = county.name.length * 7 + 8;
    const h = 16;
    const left = county.x - w / 2;
    let top = county.y - 12;
    for (const o of obstacles) {
      const overlaps = left < o.x + o.w && left + w > o.x && top < o.y + o.h && top + h > o.y;
      if (!overlaps) continue;
      const up = o.y - 3 - (top + h);
      const down = o.y + o.h + 3 - top;
      top += Math.abs(up) <= down ? up : down;
    }
    return { name: county.name, x: county.x, y: top + 12 };
  });
}

const pct = (fraction: number) => `${(fraction * 100).toFixed(3)}%`;

export type LayerMapProps = {
  layer: ParsedLayer;
  yearIndex: number;
  /** The field this workspace is about. */
  field: MapPoint;
  /** The other example fields: each is a link to its story. */
  others: readonly LinkedMapPoint[];
  /** The grid cell that holds the field, if any. */
  fieldCell: Cell | null;
  /** id of the map's heading, and of the visible "about 10 km cells" note. */
  titleId: string;
  noteId: string;
};

export function LayerMap({ layer, yearIndex, field, others, fieldCell, titleId, noteId }: LayerMapProps) {
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const hatchId = useId();
  const cellRefs = useRef<(SVGRectElement | null)[]>([]);
  const [hovered, setHovered] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const [roving, setRoving] = useState<number>(fieldCell?.index ?? 0);
  const [hotMarker, setHotMarker] = useState<string | null>(null);

  const year = layer.years[yearIndex];

  const { boxes, grid, rows, byPosition } = useMemo(() => {
    const cellBoxes: Box[] = layer.cells.map((cell) => {
      const [x0, y0] = PROJECTION.project([cell.lon - layer.stepLon / 2, cell.lat + layer.stepLat / 2]);
      const [x1, y1] = PROJECTION.project([cell.lon + layer.stepLon / 2, cell.lat - layer.stepLat / 2]);
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    });
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const b of cellBoxes) {
      left = Math.min(left, b.x);
      top = Math.min(top, b.y);
      right = Math.max(right, b.x + b.w);
      bottom = Math.max(bottom, b.y + b.h);
    }
    const grouped = new Map<number, Cell[]>();
    const lookup = new Map<string, Cell>();
    for (const cell of layer.cells) {
      const list = grouped.get(cell.row);
      if (list) list.push(cell);
      else grouped.set(cell.row, [cell]);
      lookup.set(`${cell.row}:${cell.col}`, cell);
    }
    return {
      boxes: cellBoxes,
      grid: { x: left, y: top, w: right - left, h: bottom - top },
      rows: [...grouped.entries()].sort((a, b) => a[0] - b[0]),
      byPosition: lookup,
    };
  }, [layer]);

  const markers = useMemo(() => layoutMarkers(field, others, grid), [field, others, grid]);
  const countyLabels = useMemo(() => placeCountyLabels(markers), [markers]);

  const rovingIndex = roving < layer.cells.length ? roving : 0;
  const activeIndex = hovered ?? focused;
  const activeCell = activeIndex !== null ? layer.cells[activeIndex] : undefined;
  const activeBox = activeIndex !== null ? boxes[activeIndex] : undefined;
  const fieldBox = fieldCell ? boxes[fieldCell.index] : undefined;

  function neighbour(from: Cell, dRow: number, dCol: number): Cell | undefined {
    let row = from.row + dRow;
    let col = from.col + dCol;
    while (row >= 0 && row < layer.rows && col >= 0 && col < layer.cols) {
      const cell = byPosition.get(`${row}:${col}`);
      if (cell) return cell;
      row += dRow;
      col += dCol;
    }
    return undefined;
  }

  function onKeyDown(event: KeyboardEvent<SVGGElement>) {
    if (focused === null) return;
    const from = layer.cells[focused];
    if (!from) return;
    let target: Cell | undefined;
    switch (event.key) {
      case "ArrowUp":
        target = neighbour(from, -1, 0);
        break;
      case "ArrowDown":
        target = neighbour(from, 1, 0);
        break;
      case "ArrowLeft":
        target = neighbour(from, 0, -1);
        break;
      case "ArrowRight":
        target = neighbour(from, 0, 1);
        break;
      case "Home":
      case "End": {
        const inRow = layer.cells.filter((c) => c.row === from.row);
        target = event.key === "Home" ? inRow[0] : inRow[inRow.length - 1];
        break;
      }
      case "Escape":
        cellRefs.current[focused]?.blur();
        return;
      default:
        return;
    }
    event.preventDefault();
    if (target) {
      setRoving(target.index);
      cellRefs.current[target.index]?.focus();
    }
  }

  function cellLabel(cell: Cell): string {
    const value = cell.values[yearIndex];
    const where = formatLatLon(cell.lat, cell.lon, locale);
    const yours = fieldCell?.index === cell.index ? t("map.cell.yours") : "";
    if (value === null || value === undefined) return t("map.cell.noData", { where, year: String(year), yours });
    return t("map.cell.value", {
      where,
      value: valueWithUnit(layer, value, locale),
      year: String(year),
      band: layer.steps[stepIndexOf(layer, value)].label,
      yours,
    });
  }

  const scaleBar = SCALE_BAR_KM * PROJECTION.pxPerKm;

  return (
    <div className="relative border-y border-line bg-paper">
      <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} role="group" aria-labelledby={titleId} className="block h-auto w-full select-none overflow-hidden">
        <defs>
          <pattern id={hatchId} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={6} height={6} fill="var(--color-cream)" />
            <line x1={0} y1={0} x2={0} y2={6} stroke="var(--color-line)" strokeWidth={2.5} />
          </pattern>
        </defs>

        {/* The data: one square per cell. */}
        <g
          role="grid"
          aria-label={t("map.grid.aria", { layer: t(`map.layer.${layer.id}`), year: String(year), count: layer.cells.length, km: layer.cellKm })}
          aria-describedby={noteId}
          aria-rowcount={layer.rows}
          aria-colcount={layer.cols}
          onKeyDown={onKeyDown}
          onMouseLeave={() => setHovered(null)}
        >
          {rows.map(([row, cells]) => (
            <g key={row} role="row" aria-rowindex={row + 1}>
              {cells.map((cell) => {
                const box = boxes[cell.index];
                const value = cell.values[yearIndex];
                const fill = value === null || value === undefined ? `url(#${hatchId})` : layer.steps[stepIndexOf(layer, value)].color;
                return (
                  <rect
                    key={cell.index}
                    ref={(element) => {
                      cellRefs.current[cell.index] = element;
                    }}
                    role="gridcell"
                    aria-colindex={cell.col + 1}
                    aria-label={cellLabel(cell)}
                    tabIndex={cell.index === rovingIndex ? 0 : -1}
                    x={box.x + 0.5}
                    y={box.y + 0.5}
                    width={Math.max(box.w - 1, 1)}
                    height={Math.max(box.h - 1, 1)}
                    rx={1.5}
                    stroke="var(--color-loam)"
                    strokeOpacity={0.08}
                    strokeWidth={1}
                    style={{ fill, transition: "fill 200ms ease-out" }}
                    onMouseEnter={() => setHovered(cell.index)}
                    onFocus={() => {
                      setFocused(cell.index);
                      setRoving(cell.index);
                    }}
                    onBlur={() => setFocused((current) => (current === cell.index ? null : current))}
                  />
                );
              })}
            </g>
          ))}
        </g>

        <g pointerEvents="none">
          {/* The shared base over the data, unfilled: neighbouring counties as quiet context. */}
          <CountyBase projection={PROJECTION} labels={false} fill="none" />

          {/* The six county outlines again, as a dark hairline on a light casing, so they read on every step. */}
          <g fill="none" strokeLinejoin="round">
            {COUNTIES.map((county) => (
              <path key={county.name} d={county.d} stroke="var(--color-paper)" strokeOpacity={0.6} strokeWidth={3} />
            ))}
            {COUNTIES.map((county) => (
              <path key={county.name} d={county.d} stroke="var(--color-loam)" strokeOpacity={0.72} strokeWidth={1} />
            ))}
          </g>

          <g
            fill="var(--color-loam)"
            fontFamily="var(--font-sans)"
            fontSize={12.5}
            fontWeight={600}
            textAnchor="middle"
            stroke="var(--color-paper)"
            strokeWidth={3.5}
            strokeOpacity={0.85}
            strokeLinejoin="round"
            style={{ paintOrder: "stroke" }}
          >
            {countyLabels.map((county) => (
              <text key={county.name} x={county.x} y={county.y}>
                {county.name}
              </text>
            ))}
          </g>

          <text x={SOUTH_CAROLINA[0]} y={SOUTH_CAROLINA[1]} textAnchor="middle" fill="var(--color-muted)" fontFamily="var(--font-sans)" fontSize={11.5}>
            South Carolina
          </text>

          {/* The cell that holds your field. */}
          {fieldBox ? (
            <g fill="none">
              <rect x={fieldBox.x} y={fieldBox.y} width={fieldBox.w} height={fieldBox.h} rx={2} stroke="var(--color-paper)" strokeWidth={4} />
              <rect x={fieldBox.x} y={fieldBox.y} width={fieldBox.w} height={fieldBox.h} rx={2} stroke="var(--color-loam)" strokeWidth={1.75} />
            </g>
          ) : null}

          {/* The hovered or focused cell. */}
          {activeBox ? (
            <g fill="none">
              <rect x={activeBox.x} y={activeBox.y} width={activeBox.w} height={activeBox.h} rx={2} stroke="var(--color-paper)" strokeWidth={5} />
              <rect x={activeBox.x} y={activeBox.y} width={activeBox.w} height={activeBox.h} rx={2} stroke="var(--color-teal)" strokeWidth={2.5} />
            </g>
          ) : null}

          {/* Leader lines from each field to its label in the margin. */}
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            {markers.map((m) => (
              <path key={m.id} d={leaderPath(m)} stroke="var(--color-paper)" strokeOpacity={0.75} strokeWidth={3.5} />
            ))}
            {markers.map((m) => (
              <path key={m.id} d={leaderPath(m)} stroke="var(--color-loam)" strokeWidth={1} />
            ))}
          </g>

          {/* Scale bar. */}
          <g transform={`translate(16 ${MAP_H - 18})`}>
            <path d={`M0 -4V0H${scaleBar.toFixed(1)}V-4`} fill="none" stroke="var(--color-loam-2)" strokeWidth={1.25} />
            <text x={scaleBar / 2} y={-7} textAnchor="middle" fill="var(--color-loam-2)" fontFamily="var(--font-mono)" fontSize={11}>
              {SCALE_BAR_KM} km
            </text>
          </g>
        </g>

        {/* Field points. Each example field's label in the margin is the real link; its point is a second way in for a mouse. */}
        <g aria-hidden="true">
          {markers.map((m) =>
            m.current ? (
              <g key={m.id} pointerEvents="none">
                {/* Your field: a teal dot in a white ring (a hairline keeps the ring visible on the palest squares). */}
                <circle cx={m.x} cy={m.y} r={DOT_RADIUS} fill="var(--color-paper)" stroke="var(--color-loam)" strokeOpacity={0.3} strokeWidth={1} />
                <circle cx={m.x} cy={m.y} r={5.5} fill="var(--color-teal)" />
              </g>
            ) : (
              <g
                key={m.id}
                style={{ cursor: "pointer" }}
                onClick={() => {
                  if (m.href) router.push(m.href);
                }}
                onMouseEnter={() => setHotMarker(m.id)}
                onMouseLeave={() => setHotMarker(null)}
              >
                <circle cx={m.x} cy={m.y} r={13} fill="transparent" />
                {/* The other example fields: a dark loam-2 dot in a white ring, which grows when pointed at. */}
                <circle
                  cx={m.x}
                  cy={m.y}
                  r={hotMarker === m.id ? DOT_RADIUS + 1.5 : 7.5}
                  fill="var(--color-paper)"
                  stroke="var(--color-loam)"
                  strokeOpacity={0.3}
                  strokeWidth={1}
                  style={{ transition: "r 150ms ease-out" }}
                />
                <circle cx={m.x} cy={m.y} r={4.5} fill="var(--color-loam-2)" />
              </g>
            ),
          )}
        </g>
      </svg>

      {/* Field names in the side margins: real text and real links, at a steady size. */}
      <div className="pointer-events-none absolute inset-0">
        {markers.map((m) => {
          const position =
            m.side === "left"
              ? { top: pct(m.labelY / MAP_H), right: pct(1 - m.anchorX / MAP_W) }
              : { top: pct(m.labelY / MAP_H), left: pct(m.anchorX / MAP_W) };
          const frame = `pointer-events-auto absolute max-w-[132px] -translate-y-1/2 rounded-md bg-paper/85 px-1.5 py-1 text-[13px] leading-snug ${
            m.side === "left" ? "text-right" : "text-left"
          }`;
          if (m.current || !m.href) {
            return (
              <p key={m.id} className={frame} style={position}>
                <span className="block text-[12px] text-muted">{t("map.yourField")}</span>
                <span className="block font-semibold text-loam">{m.name}</span>
              </p>
            );
          }
          return (
            <Link
              key={m.id}
              href={m.href}
              className={`${frame} font-medium text-teal no-underline transition-[background-color] duration-150 hover:bg-teal-soft hover:underline ${
                hotMarker === m.id ? "bg-teal-soft underline" : ""
              }`}
              style={position}
              onMouseEnter={() => setHotMarker(m.id)}
              onMouseLeave={() => setHotMarker(null)}
              onFocus={() => setHotMarker(m.id)}
              onBlur={() => setHotMarker(null)}
            >
              <span className="sr-only">{t("map.openStory")}</span>
              {m.name}
              <Icon name="arrowRight" size={16} className="ml-1 inline-block align-[-3px]" />
            </Link>
          );
        })}
      </div>

      {activeCell && activeBox ? (
        <CellCard layer={layer} cell={activeCell} box={activeBox} yearIndex={yearIndex} isFieldCell={fieldCell?.index === activeCell.index} />
      ) : null}
    </div>
  );
}

/** The value of the hovered or focused cell. Screen readers get the same words from the cell itself. */
function CellCard({ layer, cell, box, yearIndex, isFieldCell }: { layer: ParsedLayer; cell: Cell; box: Box; yearIndex: number; isFieldCell: boolean }) {
  const t = useT();
  const locale = useLocale();
  const value = cell.values[yearIndex];
  const year = layer.years[yearIndex];
  // Near the top of the map the card drops below the cell so it never leaves the map.
  const below = box.y < 170;
  const hasValue = value !== null && value !== undefined;
  const step = hasValue ? stepIndexOf(layer, value) : null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-20 w-60 rounded-control border border-line bg-paper px-3.5 py-3 shadow-lift"
      style={{
        left: `clamp(128px, ${pct((box.x + box.w / 2) / MAP_W)}, calc(100% - 128px))`,
        top: pct((below ? box.y + box.h : box.y) / MAP_H),
        transform: below ? "translate(-50%, 8px)" : "translate(-50%, calc(-100% - 8px))",
      }}
    >
      {hasValue && step !== null ? (
        <>
          <p className="flex items-center gap-2">
            <span className="size-3.5 shrink-0 rounded-[4px] border border-loam/15" style={{ background: layer.steps[step].color }} />
            <span className="figure text-[22px] font-medium leading-none text-loam">{formatValue(layer, value)}</span>
          </p>
          <p className="mt-1.5 text-[13px] leading-snug text-loam-2">{layer.unit ? unitAfter(value, layer.unit, locale) : t("map.legend.noUnit")}</p>
          <p className="mt-1 text-[13px] leading-snug text-loam-2">
            {t(`map.layer.${layer.id}`)}, <span className="figure">{year}</span>
          </p>
          <p className="mt-0.5 text-[13px] leading-snug text-loam-2">
            {t("map.card.colourBand")} <span className="figure">{layer.steps[step].label}</span>
          </p>
        </>
      ) : (
        <p className="font-medium leading-snug text-loam">
          {t("map.card.noData")} <span className="figure">{year}</span>
        </p>
      )}
      <p className="figure mt-0.5 text-[12px] text-muted">{formatLatLon(cell.lat, cell.lon, locale)}</p>
      {isFieldCell ? <p className="mt-1 text-[13px] font-medium text-teal">{t("map.card.yours")}</p> : null}
      <p className="mt-2 border-t border-line pt-2 text-[12px] leading-snug text-muted">
        {t("map.panel.cells1")} {layer.cellKm} {t("map.panel.cells2")}
      </p>
    </div>
  );
}
