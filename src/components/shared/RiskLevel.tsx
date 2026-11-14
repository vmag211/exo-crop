// Risk is always a word with its colour: low / medium / high = field-green / wheat / clay.
// Never colour alone.

import { RISK_WORD } from "@/components/shared/format";
import type { RiskLevel as Level } from "@/lib/types";

/** Background + text classes that pass 4.5:1 (white on field-green and clay, loam on wheat). */
export const RISK_FILL: Record<Level, string> = {
  low: "bg-field-green text-paper",
  medium: "bg-wheat text-loam",
  high: "bg-clay text-paper",
};
export const RISK_COLOR: Record<Level, string> = {
  low: "var(--color-field-green)",
  medium: "var(--color-wheat)",
  high: "var(--color-clay)",
};

export function RiskLevel({
  level,
  suffix = "risk",
  className = "",
}: {
  level: Level;
  /** Word after the level: "High risk". Pass "" for just "High". */
  suffix?: string;
  className?: string;
}) {
  return (
    <span className={`inline-flex h-7 items-center rounded-full px-3 text-[13px] font-medium ${RISK_FILL[level]} ${className}`}>
      {RISK_WORD[level]}
      {suffix ? ` ${suffix}` : ""}
    </span>
  );
}
