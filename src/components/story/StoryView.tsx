// Field story (?view=story): the first screen after the descent, laid out as a calm field report.
// Top to bottom: who and where the field is (StoryHeader), the key figures (AtAGlance), what has
// been grown on it (CropHistoryCard), the five findings (FindingsGrid), and the dark band that
// hands over to Compare (NextStep).
// Server component; the only client code is the link that carries ?scenario= (CompareLink).

import { AtAGlance } from "@/components/story/AtAGlance";
import { CropHistoryCard } from "@/components/story/CropHistoryCard";
import { FindingsGrid } from "@/components/story/FindingsGrid";
import { NextStep } from "@/components/story/NextStep";
import { StoryHeader } from "@/components/story/StoryHeader";
import type { LoadedField } from "@/lib/content";
import type { Glossary } from "@/lib/types";

export type StoryViewProps = { field: LoadedField; glossary: Glossary };

const TITLE_ID = "story-title";

export function StoryView({ field, glossary }: StoryViewProps) {
  return (
    <article aria-labelledby={TITLE_ID} className="flex flex-col gap-12 pb-6">
      <StoryHeader field={field} titleId={TITLE_ID} />
      <AtAGlance field={field} />
      <CropHistoryCard field={field} glossary={glossary} />
      <FindingsGrid field={field} glossary={glossary} />
      <NextStep field={field} />
    </article>
  );
}
