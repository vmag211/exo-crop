// White paper card: 1 px line border, soft long shadow, 14 px radius.

import type { HTMLAttributes } from "react";

export const CARD_CLASS = "rounded-card border border-line bg-paper shadow-card";

export function Card({
  className = "",
  padded = true,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { padded?: boolean }) {
  return <div className={`${CARD_CLASS} ${padded ? "p-6" : ""} ${className}`} {...rest} />;
}
