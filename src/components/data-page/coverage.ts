// How a live service's coverage is written in words and drawn as a Chip. One place, so the live-services
// table and the badge on each dataset card always say the same thing.

import type { LiveCoverage } from "@/components/data-page/catalog";
import type { ChipTone } from "@/components/shared/Chip";
import type { Locale } from "@/lib/i18n/locales";
import { translate, type MessageKey } from "@/lib/i18n/translate";

/** Worldwide is the soft teal chip; anything narrower is wheat, so a limit is never a quiet default. */
export const COVERAGE_TONE: Record<LiveCoverage, ChipTone> = {
  global: "soft",
  us: "wheat",
  minnesota: "wheat",
};

const COVERAGE_KEY: Record<LiveCoverage, MessageKey> = {
  global: "dataPage.coverage.global",
  us: "dataPage.coverage.us",
  minnesota: "dataPage.coverage.minnesota",
};

/** "Worldwide", "United States only", "Minnesota only" (or the Spanish words). */
export function coverageLabel(coverage: LiveCoverage, locale: Locale = "en"): string {
  return translate(locale, COVERAGE_KEY[coverage]);
}
