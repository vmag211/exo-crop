// Button styles. Primary: teal fill, white text. Secondary: white with a line border. On a dark teal
// section use inverse (white fill, teal-deep text) and ghost-inverse (outline, white text). Use
// `buttonClass` on a next/link <Link> for navigation that looks like a button.

import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "inverse" | "ghost-inverse";
export type ButtonSize = "md" | "sm" | "lg";

// Disabled and aria-disabled controls never react to hover (`not-disabled:` / `not-aria-disabled:`
// work on links too; `enabled:` would switch hover off for every <a> button). A disabled primary is
// not faded: teal-soft with muted text is 4.54:1, so "Open this field" stays readable while it waits.
const BASE =
  "inline-flex items-center justify-center gap-2 rounded-control font-medium tracking-[-0.01em] no-underline " +
  "transition-[background-color,border-color,color,transform,box-shadow] duration-150 active:scale-[0.98] " +
  "disabled:cursor-not-allowed disabled:active:scale-100 aria-disabled:pointer-events-none";
const SIZES: Record<ButtonSize, string> = {
  md: "h-12 px-5 text-base",
  sm: "h-10 px-4 text-[15px]",
  lg: "h-14 px-7 text-[17px]",
};
// Class names are written out in full (never built from a template), so Tailwind's scanner finds them.
const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "border border-transparent bg-teal text-paper shadow-[inset_0_1px_0_rgb(255_255_255/0.14)] not-disabled:not-aria-disabled:hover:bg-teal-deep " +
    "disabled:border-line disabled:bg-teal-soft disabled:text-muted disabled:shadow-none " +
    "aria-disabled:border-line aria-disabled:bg-teal-soft aria-disabled:text-muted aria-disabled:shadow-none",
  secondary:
    "border border-line bg-paper text-loam not-disabled:not-aria-disabled:hover:border-sage not-disabled:not-aria-disabled:hover:bg-teal-soft " +
    "disabled:opacity-45 aria-disabled:opacity-45",
  inverse:
    "border border-transparent bg-paper text-teal-deep focus-visible:outline-paper not-disabled:not-aria-disabled:hover:bg-teal-soft " +
    "disabled:opacity-45 aria-disabled:opacity-45",
  "ghost-inverse":
    "border border-paper/40 bg-transparent text-paper focus-visible:outline-paper not-disabled:not-aria-disabled:hover:border-paper/60 not-disabled:not-aria-disabled:hover:bg-paper/10 " +
    "disabled:opacity-45 aria-disabled:opacity-45",
};

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", extra = ""): string {
  return `${BASE} ${SIZES[size]} ${VARIANTS[variant]} ${extra}`.trim();
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <button type={type} className={buttonClass(variant, size, className)} {...rest} />;
}
