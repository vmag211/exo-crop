"use client";

// SeasonBars, with the language taken from the page. A client component only to read the locale: its
// props are plain data (crop names, a region, numbers), so Server and Client Components both render it
// without passing a locale. The drawing itself is SeasonBarsBody in SeasonBars.tsx.

import { SeasonBarsBody, type SeasonBarsProps } from "@/components/shared/SeasonBars";
import { useLocale } from "@/lib/i18n/client";

export function SeasonBarsLocale(props: SeasonBarsProps) {
  return <SeasonBarsBody {...props} locale={useLocale()} />;
}
