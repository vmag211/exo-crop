// The gauge of the soil water bucket: a straight-walled vessel, so height is proportional to
// water. Hand-built SVG with no viewBox (1 unit = 1 CSS px) at 2 px per percent: 0 % is the floor
// and 100 % is the rim. The water, the forecast rain and the "enough to plant" line sit at their
// true heights. Named levels are HTML text beside the gauge, joined to it by leader lines; when
// two levels are close the labels move apart, the marks never do.
// Rendered only inside the plant view (a client component), so it may read the language with hooks.

import { formatDepth, formatPct, isTraceDepth, isTracePct, type BucketModel } from "@/components/plant/bucket/model";
import { useLocale, useT } from "@/lib/i18n/client";

// Vertical scale.
const PX_PER_PCT = 2;
const RIM = 20; // y of 100 %
const FLOOR = RIM + 100 * PX_PER_PCT; // y of 0 %
const HEIGHT = FLOOR + 20;

// The vessel. LEFT and RIGHT are the inside faces of the walls.
const LEFT = 42;
const RIGHT = LEFT + 64;
const CORNER = 7; // inside radius of the two bottom corners
const WALL = 2;
const WALL_L = LEFT - WALL / 2; // wall centre lines
const WALL_R = RIGHT + WALL / 2;
const LIP = 6;

// Percent axis on the left.
const AXIS_TEXT_X = WALL_L - LIP - 2;
const MAJOR_TICKS = [0, 25, 50, 75, 100];
const MINOR_TICKS = Array.from({ length: 21 }, (_, i) => i * 5).filter((p) => p % 25 !== 0);

// Leader lines and labels on the right.
const REACH = WALL_R + LIP; // where the rim lip and the dashed line end
const DOT_X = RIGHT + WALL + 3.5;
const ELBOW_START = REACH + 4;
const ELBOW_END = ELBOW_START + 10;
const SVG_WIDTH = ELBOW_END + 4;
const LABEL_X = SVG_WIDTH + 4;
const LABEL_GAP = 35; // least distance between two label centres (a label is 31 px tall)
const LABEL_MIN = 16;
const LABEL_MAX = HEIGHT - 16;

// Colours: tokens only.
const WATER = "var(--color-sky)";
const WATER_EDGE = "color-mix(in srgb, var(--color-sky) 60%, var(--color-loam))";
const RAIN_GROUND = "color-mix(in srgb, var(--color-sky) 20%, var(--color-paper))";

const levelY = (pct: number) => FLOOR - pct * PX_PER_PCT;
const round = (n: number) => Math.round(n * 100) / 100;

/** Outline of the inside of the vessel from `top` down to the floor (round bottom corners). */
function fillPath(top: number): string | null {
  const depth = FLOOR - top;
  if (depth <= 0) return null;
  const arc = `A${CORNER} ${CORNER} 0 0 1`;
  if (depth >= CORNER) {
    return `M${LEFT} ${round(top)}H${RIGHT}V${FLOOR - CORNER}${arc} ${RIGHT - CORNER} ${FLOOR}H${LEFT + CORNER}${arc} ${LEFT} ${FLOOR - CORNER}Z`;
  }
  // The surface is inside the rounded corners: it is narrower than the vessel.
  const inset = round(CORNER - Math.sqrt(CORNER * CORNER - (CORNER - depth) ** 2));
  return `M${LEFT + inset} ${round(top)}H${RIGHT - inset}${arc} ${RIGHT - CORNER} ${FLOOR}H${LEFT + CORNER}${arc} ${LEFT + inset} ${round(top)}Z`;
}

/**
 * Diagonal stripes for the band between `top` and `bottom`, clipped to the band by arithmetic
 * (no <pattern>, so no ids). Stripes sit on fixed lines x + y = n * step, so they do not slide
 * when a level changes.
 */
function stripePath(top: number, bottom: number, step = 7): string | null {
  const width = RIGHT - LEFT;
  const height = bottom - top;
  if (height < 1) return null;
  const origin = LEFT + bottom;
  const parts: string[] = [];
  for (let n = Math.ceil((origin - height) / step); n * step < origin + width; n++) {
    const k = n * step - origin; // (x - LEFT) - (bottom - y) along this stripe
    const u0 = Math.max(0, k);
    const u1 = Math.min(width, k + height);
    if (u1 - u0 < 0.5) continue;
    parts.push(`M${round(LEFT + u0)} ${round(bottom - (u0 - k))}L${round(LEFT + u1)} ${round(bottom - (u1 - k))}`);
  }
  return parts.length > 0 ? parts.join("") : null;
}

/**
 * Label heights: keep the order, hold centres at least `gap` apart inside [min, max], and move
 * each label as little as possible (pool adjacent violators). `wanted` must be ascending.
 */
function spreadLabels(wanted: readonly number[], gap: number, min: number, max: number): number[] {
  const blocks: { sum: number; count: number }[] = [];
  wanted.forEach((y, i) => {
    let block = { sum: y - i * gap, count: 1 };
    for (let prev = blocks[blocks.length - 1]; prev && prev.sum / prev.count > block.sum / block.count; prev = blocks[blocks.length - 1]) {
      block = { sum: prev.sum + block.sum, count: prev.count + block.count };
      blocks.pop();
    }
    blocks.push(block);
  });
  const highest = Math.max(min, max - (wanted.length - 1) * gap);
  const out: number[] = [];
  for (const block of blocks) {
    const base = Math.min(Math.max(block.sum / block.count, min), highest);
    for (let k = 0; k < block.count; k++) out.push(round(base + out.length * gap));
  }
  return out;
}

type Callout = {
  key: string;
  word: string;
  figures: string;
  /** Height on the gauge that the label names. */
  anchor: number;
  /** A dot marks levels that have no line of their own reaching past the wall. */
  dot: boolean;
};

export function BucketGauge({ model }: { model: BucketModel }) {
  const t = useT();
  const locale = useLocale();
  const yNow = levelY(model.currentPct);
  const yAfter = levelY(model.afterPct);
  const yPlant = levelY(model.plantLinePct);
  const rainMm = model.rainMm !== null && model.rainMm > 0 ? model.rainMm : null;

  const rainFill = rainMm !== null && model.rainShownPct > 0 ? fillPath(yAfter) : null;
  const stripes = rainFill ? stripePath(yAfter, Math.min(yNow, FLOOR - CORNER)) : null;
  const waterFill = fillPath(yNow);

  const callouts: Callout[] = [
    { key: "full", word: t("plant.gauge.full"), figures: formatDepth(model.capacityMm, model.units, locale), anchor: RIM, dot: false },
  ];
  if (rainMm !== null) {
    const depth = formatDepth(rainMm, model.units, locale);
    // The label column is narrow and never wraps, so a trace drops what would not fit or read well:
    // "under 0.01 in" stands alone (no "+"), and a share that rounds to "under 1 %" is left out.
    // When the rain does not all fit, its share of the bucket is not what the stripes show.
    const figures = isTraceDepth(rainMm, model.units)
      ? depth
      : model.overflows || isTracePct(model.rainPct)
        ? `+${depth}`
        : `+${depth} · ${formatPct(model.rainPct, locale)}`;
    callouts.push({
      key: "rain",
      word: t("plant.gauge.rain"),
      figures,
      anchor: (yNow + yAfter) / 2,
      dot: true,
    });
  }
  callouts.push(
    {
      key: "now",
      word: t("plant.gauge.now"),
      figures: `${formatDepth(model.currentMm, model.units, locale)} · ${formatPct(model.currentPct, locale)}`,
      anchor: yNow,
      dot: true,
    },
    {
      key: "plant",
      word: t("plant.gauge.plant"),
      figures: `${formatDepth(model.plantLineMm, model.units, locale)} · ${formatPct(model.plantLinePct, locale)}`,
      anchor: yPlant,
      dot: false,
    },
  );
  // Top to bottom by height; equal heights keep the order above.
  const ordered = callouts
    .map((callout, index) => ({ callout, index }))
    .sort((a, b) => a.callout.anchor - b.callout.anchor || a.index - b.index)
    .map((entry) => entry.callout);
  const labelY = spreadLabels(
    ordered.map((c) => c.anchor),
    LABEL_GAP,
    LABEL_MIN,
    LABEL_MAX,
  );

  // The dashed line starts and ends on a dash.
  const dashCount = 10;
  const dash = 5;
  const dashGap = round((REACH - (WALL_L - LIP) - dashCount * dash) / (dashCount - 1));

  return (
    <div className="relative" style={{ height: HEIGHT }}>
      <svg
        aria-hidden="true"
        focusable="false"
        width={SVG_WIDTH}
        height={HEIGHT}
        className="absolute left-0 top-0 overflow-visible"
      >
        {/* Empty vessel */}
        <path d={fillPath(RIM) ?? undefined} fill="var(--color-cream)" />

        {/* Forecast rain: striped, on top of the water, capped at the rim */}
        {rainFill ? <path d={rainFill} style={{ fill: RAIN_GROUND }} /> : null}
        {stripes ? <path d={stripes} fill="none" stroke={WATER} strokeWidth={1.6} /> : null}
        {rainFill ? (
          <line x1={LEFT} x2={RIGHT} y1={round(yAfter + 0.5)} y2={round(yAfter + 0.5)} stroke={WATER} strokeWidth={1} />
        ) : null}

        {/* Water in the root zone now */}
        {waterFill ? <path d={waterFill} fill={WATER} /> : null}
        {model.currentPct * PX_PER_PCT >= CORNER ? (
          <line
            x1={LEFT}
            x2={RIGHT}
            y1={round(yNow + 0.75)}
            y2={round(yNow + 0.75)}
            strokeWidth={1.5}
            style={{ stroke: WATER_EDGE }}
          />
        ) : null}

        {/* Percent axis: a tick every 5 %, a figure every 25 % */}
        <g stroke="var(--color-muted)" strokeWidth={1}>
          {MINOR_TICKS.map((p) => (
            <line key={p} x1={WALL_L - 4} x2={WALL_L - 1} y1={levelY(p)} y2={levelY(p)} strokeOpacity={0.55} />
          ))}
          {MAJOR_TICKS.map((p) => (
            <line key={p} x1={WALL_L - LIP} x2={WALL_L - 1} y1={levelY(p)} y2={levelY(p)} />
          ))}
        </g>
        {MAJOR_TICKS.map((p) => (
          <text
            key={p}
            x={AXIS_TEXT_X}
            y={levelY(p)}
            dy="0.35em"
            textAnchor="end"
            className={`figure text-[11px] ${p === 0 || p === 100 ? "fill-loam font-medium" : "fill-muted"}`}
          >
            {formatPct(p, locale)}
          </text>
        ))}

        {/* The vessel: open at the top, the rim is 100 % */}
        <path
          d={`M${WALL_L - LIP} ${RIM}H${WALL_L}V${FLOOR - CORNER}A${CORNER + 1} ${CORNER + 1} 0 0 0 ${LEFT + CORNER} ${FLOOR + 1}H${RIGHT - CORNER}A${CORNER + 1} ${CORNER + 1} 0 0 0 ${WALL_R} ${FLOOR - CORNER}V${RIM}H${REACH}`}
          fill="none"
          stroke="var(--color-loam)"
          strokeWidth={WALL}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Enough to plant: dashed, across the vessel and past both walls */}
        <line
          x1={WALL_L - LIP}
          x2={REACH}
          y1={yPlant}
          y2={yPlant}
          stroke="var(--color-loam)"
          strokeWidth={1.5}
          strokeDasharray={`${dash} ${dashGap}`}
        />

        {/* Leader lines from each level to its label */}
        <g fill="none" stroke="var(--color-muted)" strokeWidth={1} strokeLinejoin="round">
          {ordered.map((c, i) => (
            <path
              key={c.key}
              d={`M${c.dot ? DOT_X : REACH + 2} ${round(c.anchor)}H${ELBOW_START}L${ELBOW_END} ${labelY[i]}H${SVG_WIDTH}`}
            />
          ))}
        </g>
        {ordered.map((c) =>
          c.dot ? <circle key={c.key} cx={DOT_X} cy={round(c.anchor)} r={1.75} fill="var(--color-loam-2)" /> : null,
        )}
      </svg>

      <dl className="m-0">
        {ordered.map((c, i) => (
          <div
            key={c.key}
            className="absolute right-0 -translate-y-1/2 whitespace-nowrap"
            style={{ left: LABEL_X, top: labelY[i] }}
          >
            <dt className="text-[13px] font-medium leading-4 text-loam">{c.word}</dt>
            <dd className="figure m-0 text-[12px] leading-[15px] text-loam-2">{c.figures}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
