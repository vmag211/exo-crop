// Risk is always a word with its colour: low / medium / high = risk-low (green-teal) / wheat / clay.
// Low risk is deliberately not the accent teal, so it never reads as "selected". Never colour alone.

import { RISK_WORD } from "@/components/shared/format";
import type { RiskLevel as Level } from "@/lib/types";

/** Background + text classes that pass 4.5:1 (white on risk-low 6.3, white on clay 5.0, loam on wheat 8.2). */
export const RISK_FILL: Record<Level, string> = {
  low: "bg-risk-low text-paper",
  medium: "bg-risk-medium text-loam",
  high: "bg-risk-high text-paper",
};
export const RISK_COLOR: Record<Level, string> = {
  low: "var(--color-risk-low)",
  medium: "var(--color-risk-medium)",
  high: "var(--color-risk-high)",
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
