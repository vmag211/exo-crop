// The two button styles. Primary: field-green fill, white text, 48 px tall. Secondary: white with
// a line border. Use `buttonClass` on a next/link <Link> for navigation that looks like a button.

import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary";
export type ButtonSize = "md" | "sm";

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-control font-medium no-underline " +
  "transition-[background-color,border-color,transform,box-shadow] duration-150 active:scale-[0.98] " +
  "disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100 aria-disabled:pointer-events-none aria-disabled:opacity-45";
const SIZES: Record<ButtonSize, string> = { md: "h-12 px-5 text-base", sm: "h-10 px-4 text-[15px]" };
const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-field-green text-paper hover:bg-loam shadow-card",
  secondary: "border border-line bg-paper text-loam hover:border-sage hover:bg-sage-soft",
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
