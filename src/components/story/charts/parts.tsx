// Small pieces every finding chart shares: the ink (colours mixed from the design tokens), the
// units subtitle, keys and the hover readout. Server-safe: no hooks, no state.
//
// House style for the charts: a 1 px hairline grid in `line`, a 1.75 px data stroke, axis text in
// muted Geist Mono at 12 px, figures tabular, and a direct label on the mark wherever it fits (a key
// only where a mark needs explaining). Data is teal. A comparison, a trend or a secondary series is
// sky or loam-2. Risk colours (RISK_COLOR) are never used here except beside the risk word.

import type { CSSProperties, ReactNode } from "react";

import { EmptyState } from "@/components/shared/States";

/** Chart colours, all mixed from the tokens in src/app/globals.css (no literals). */
export const INK = {
  /** The data: lines, points, the recent period, the frost-free window. */
  data: "var(--color-teal)",
  /** A faint teal wash for an area under a line that starts at zero. */
  dataWash: "color-mix(in srgb, var(--color-teal) 10%, transparent)",
  /** The earlier period of a before-and-after pair: pale sky, with `compareEdge` as its outline. */
  comparePale: "color-mix(in srgb, var(--color-sky) 55%, var(--color-paper))",
  /** Darker sky: edges and a secondary series. Passes 3:1 on paper. */
  compareEdge: "color-mix(in srgb, var(--color-sky) 75%, var(--color-loam))",
  /** A wash of sky for the part of the year when frost is possible. */
  skyWash: "color-mix(in srgb, var(--color-sky) 26%, var(--color-paper))",
  /** A second kind of event on the same axis (heat): loam-2 stripes, so it differs from solid fills without relying on hue. */
  stripe:
    "repeating-linear-gradient(135deg, var(--color-loam-2) 0 1.5px, var(--color-paper) 1.5px 4px)",
  /** Quiet ink for whiskers, trend lines and axis furniture. */
  rule: "color-mix(in srgb, var(--color-loam-2) 70%, var(--color-paper))",
} as const;

/** Axis, tick and month text: muted Geist Mono, 12 px. */
export const AXIS_TEXT = "font-mono text-[12px] leading-none tracking-normal text-muted";

/** "Not enough data" with the plain reason a chart could not be drawn. */
export function ChartEmpty({ reason }: { reason: string }) {
  return <EmptyState>{reason}</EmptyState>;
}

/** One line under the card headline saying what is drawn and in which unit. */
export function ChartSubtitle({ children }: { children: ReactNode }) {
  return <p className="text-caption text-loam-2">{children}</p>;
}

/** A filled key for bars and fills. Pass a class (hatch, token fill) or a style (mixed ink). */
export function FillKey({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return <span aria-hidden="true" className={`size-3 shrink-0 rounded-[3px] ${className}`} style={style} />;
}

/** A line key, optionally dashed (trend) or with a point on it (yearly values). */
export function LineKey({ color, dashed = false, point = false }: { color: string; dashed?: boolean; point?: boolean }) {
  return (
    <svg aria-hidden="true" width={22} height={10} viewBox="0 0 22 10" className="shrink-0">
      <path
        d="M1 5h20"
        fill="none"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeDasharray={dashed ? "4 4" : undefined}
      />
      {point ? <circle cx={11} cy={5} r={3} fill={color} stroke="var(--color-paper)" strokeWidth={1.5} /> : null}
    </svg>
  );
}

export function Legend({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <ul className={`flex flex-wrap items-center gap-x-4 gap-y-1 ${className}`}>{children}</ul>;
}

export function LegendItem({ swatch, children, className = "" }: { swatch: ReactNode; children: ReactNode; className?: string }) {
  return (
    <li className={`inline-flex items-center gap-1.5 text-[13px] leading-5 text-loam-2 ${className}`}>
      {swatch}
      {children}
    </li>
  );
}

/**
 * Hover readout. It sits inside a `group/mark` element and shows while the pointer is over it.
 * It only repeats numbers that are also in the chart's table, so nothing depends on hovering.
 */
export const READOUT_CLASS =
  "pointer-events-none invisible absolute z-20 w-max rounded-lg border border-line bg-paper px-2.5 py-2 text-left " +
  "opacity-0 shadow-lift transition-opacity duration-150 group-hover/mark:visible group-hover/mark:opacity-100";

/** Where a readout hangs so it stays inside the card: left edge, centre or right edge of its mark. */
export function readoutAlign(index: number, count: number, edge = 2): string {
  if (index < edge) return "left-0";
  if (index >= count - edge) return "right-0";
  return "left-1/2 -translate-x-1/2";
}

/**
 * Hairline horizontal grid line at `fromBottom` (a CSS length: pass whole pixels from `snap` so it
 * stays 1 px sharp). `dashed` marks the bottom line of an axis that does not start at zero, so it
 * reads as a cut rather than a floor.
 */
export function GridLine({
  fromBottom,
  strong = false,
  dashed = false,
}: {
  fromBottom: string;
  strong?: boolean;
  dashed?: boolean;
}) {
  return (
    <span
      className={`pointer-events-none absolute inset-x-0 ${
        dashed ? "h-0 border-t border-dashed border-loam/30" : `h-px ${strong ? "bg-loam/30" : "bg-line"}`
      }`}
      style={{ bottom: fromBottom }}
    />
  );
}

/** Tick label in the left gutter, centred on its grid line. */
export function YTick({ fromBottom, children }: { fromBottom: string; children: ReactNode }) {
  return (
    <span className="figure absolute right-0 translate-y-1/2 whitespace-nowrap text-[12px] leading-none text-muted" style={{ bottom: fromBottom }}>
      {children}
    </span>
  );
}
