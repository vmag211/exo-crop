// Line icons used only by Ask Exo Crop, drawn to match shared/Icon: 24 px grid, 1.6 px stroke,
// round caps and joins, currentColor. Always shown beside a text label, so hidden from readers.

import type { ReactNode } from "react";

type GlyphProps = { size?: 16 | 20 | 24; className?: string };

function Glyph({ size = 20, className, children }: GlyphProps & { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className ?? ""}`}
    >
      {children}
    </svg>
  );
}

/** Exo Crop's answer mark: a satellite on its orbit around the Earth. */
export function OrbitMark(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="3.4" />
      <ellipse cx="12" cy="12" rx="9" ry="4.1" transform="rotate(-30 12 12)" />
      <circle cx="19.8" cy="7.5" r="1.5" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

/** Saved answer: a bookmark. */
export function SavedIcon(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <path d="M7 4h10v16l-5-3.6L7 20V4Z" />
    </Glyph>
  );
}

const SIGNAL = "M4.2 9.7a11 11 0 0 1 15.6 0M7.05 12.55a7 7 0 0 1 9.9 0M9.9 15.4a3 3 0 0 1 4.2 0M12 18.6v.1";

/** Live answer, needs internet: a signal. */
export function SignalIcon(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <path d={SIGNAL} />
    </Glyph>
  );
}

/** No connection: the signal, struck through. */
export function SignalOffIcon(props: GlyphProps) {
  return (
    <Glyph {...props}>
      <path d={SIGNAL} />
      <path d="M4.5 4.5l15 15" />
    </Glyph>
  );
}
