// White paper card: 1 px line border, soft long shadow, 14 px radius. The dark card (teal-deep, white
// text) is for a card that sits inside a dark section or needs to stand out on a cream page.

import type { HTMLAttributes } from "react";

export const CARD_CLASS = "rounded-card border border-line bg-paper shadow-card";
/** `on-dark` (globals.css) makes text, links and focus rings white inside the card. */
export const CARD_DARK_CLASS = "on-dark rounded-card border border-paper/10 bg-teal-deep text-paper";

export function Card({
  className = "",
  padded = true,
  tone = "paper",
  ...rest
}: HTMLAttributes<HTMLDivElement> & { padded?: boolean; tone?: "paper" | "dark" }) {
  return <div className={`${tone === "dark" ? CARD_DARK_CLASS : CARD_CLASS} ${padded ? "p-6" : ""} ${className}`} {...rest} />;
}
