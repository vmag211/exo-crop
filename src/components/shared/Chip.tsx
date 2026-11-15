// A small rounded label: a status, a tag, "Sample". Words, not colour alone. The `inverse` tone is
// for dark teal sections (the header, the landing hero).

import type { ReactNode } from "react";

import { Icon, type IconName } from "@/components/shared/Icon";

export type ChipTone = "teal" | "soft" | "outline" | "wheat" | "inverse";
export type ChipSize = "sm" | "md";

const TONES: Record<ChipTone, string> = {
  teal: "border border-transparent bg-teal text-paper",
  soft: "border border-transparent bg-teal-soft text-teal",
  outline: "border border-line bg-paper text-loam-2",
  wheat: "border border-wheat bg-wheat/15 text-loam",
  inverse: "border border-paper/20 bg-paper/10 text-paper",
};
const SIZES: Record<ChipSize, string> = {
  sm: "h-6 gap-1 px-2.5 text-[12px]",
  md: "h-7 gap-1.5 px-3 text-[13px]",
};

export function chipClass(tone: ChipTone = "soft", size: ChipSize = "md", extra = ""): string {
  return `inline-flex shrink-0 items-center whitespace-nowrap rounded-full font-medium leading-none ${SIZES[size]} ${TONES[tone]} ${extra}`.trim();
}

export function Chip({
  tone = "soft",
  size = "md",
  icon,
  children,
  className = "",
}: {
  tone?: ChipTone;
  size?: ChipSize;
  icon?: IconName;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={chipClass(tone, size, className)}>
      {icon ? <Icon name={icon} size={16} /> : null}
      {children}
    </span>
  );
}
