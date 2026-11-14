// The two button styles. Primary: field-green fill, white text, 48 px tall. Secondary: white with
// a line border. Use `buttonClass` on a next/link <Link> for navigation that looks like a button.

import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary";
export type ButtonSize = "md" | "sm";

// Disabled and aria-disabled controls never react to hover (`not-disabled:` / `not-aria-disabled:`
// work on links too; `enabled:` would switch hover off for every <a> button). A disabled primary is
// not faded: sage-soft with muted text is 4.68:1, so "Open this field" stays readable while it waits.
const BASE =
  "inline-flex items-center justify-center gap-2 rounded-control font-medium no-underline " +
  "transition-[background-color,border-color,transform,box-shadow] duration-150 active:scale-[0.98] " +
  "disabled:cursor-not-allowed disabled:active:scale-100 aria-disabled:pointer-events-none";
const SIZES: Record<ButtonSize, string> = { md: "h-12 px-5 text-base", sm: "h-10 px-4 text-[15px]" };
const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "border border-transparent bg-field-green text-paper shadow-card not-disabled:not-aria-disabled:hover:bg-loam " +
    "disabled:border-line disabled:bg-sage-soft disabled:text-muted disabled:shadow-none " +
    "aria-disabled:border-line aria-disabled:bg-sage-soft aria-disabled:text-muted aria-disabled:shadow-none",
  secondary:
    "border border-line bg-paper text-loam not-disabled:not-aria-disabled:hover:border-sage not-disabled:not-aria-disabled:hover:bg-sage-soft " +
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
