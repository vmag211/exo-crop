// The body of /honduras, the app's sample case: a deep-teal hero, the coarse-data band, the ways to
// farm the plot (moved up so the options come right after the problem), a year in the dry corridor (five
// findings in calendar order), the best day to
// plant, and a closing band. Rendered entirely from data/fields/choluteca.json (a LoadedField) and
// the glossary, offline: every number on this page comes from that file, and a missing or oddly
// shaped piece shows "Not enough data" with the reason instead of crashing. Server component.

import { ClosingBand } from "@/components/honduras/ClosingBand";
import { CoarseBanner } from "@/components/honduras/CoarseBanner";
import { HondurasHero } from "@/components/honduras/HondurasHero";
import { PlantingNote } from "@/components/honduras/PlantingNote";
import { Strategies } from "@/components/honduras/Strategies";
import { YearStory } from "@/components/honduras/YearStory";
import { fieldInfo, notEnoughDataReason } from "@/components/shared/fieldMeta";
import type { LoadedField } from "@/lib/content";
import { getLocale } from "@/lib/i18n/server";
import type { Glossary } from "@/lib/types";

export async function HondurasView({ field, glossary }: { field: LoadedField; glossary: Glossary }) {
  const locale = await getLocale();
  const info = fieldInfo(field, locale);
  // The file's own note on why there is no crop history; if it has none, the shared reason for this kind of gap.
  const coarseNote = info.cropHistoryNote ?? notEnoughDataReason(info, "cropHistory", locale);

  return (
    <main id="main" className="flex-1">
      <HondurasHero field={field} sample={info.sample} />
      <CoarseBanner note={coarseNote} sample={info.sample} />
      <Strategies field={field} glossary={glossary} />
      <YearStory field={field} glossary={glossary} />
      <PlantingNote field={field} glossary={glossary} />
      <ClosingBand />
    </main>
  );
}
