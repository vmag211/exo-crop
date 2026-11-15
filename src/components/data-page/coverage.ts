// How a live service's coverage is written in words and drawn as a Chip. One place, so the live-services
// table and the badge on each dataset card always say the same thing.

import type { LiveCoverage } from "@/components/data-page/catalog";
import type { ChipTone } from "@/components/shared/Chip";

/** Worldwide is the soft teal chip; anything narrower is wheat, so a limit is never a quiet default. */
export const COVERAGE: Record<LiveCoverage, { label: string; tone: ChipTone }> = {
  global: { label: "Worldwide", tone: "soft" },
  us: { label: "United States only", tone: "wheat" },
  minnesota: { label: "Minnesota only", tone: "wheat" },
};
