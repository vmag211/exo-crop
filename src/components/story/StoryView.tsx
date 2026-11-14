// Field story (?view=story): the first screen after the descent, laid out as a calm field report.
// Top to bottom: who and where the field is (StoryHeader), the NASA findings that stand out
// (AtAGlance), what has been grown on it (CropHistoryCard), then the five findings and the step
// into Compare (FindingsGrid).
// Server component; the only client code is the link that carries ?scenario= (CompareLink).

import { AtAGlance } from "@/components/story/AtAGlance";
import { CropHistoryCard } from "@/components/story/CropHistoryCard";
import { FindingsGrid } from "@/components/story/FindingsGrid";
import { StoryHeader } from "@/components/story/StoryHeader";
import type { LoadedField } from "@/lib/content";
import type { Glossary } from "@/lib/types";

export type StoryViewProps = { field: LoadedField; glossary: Glossary };

const TITLE_ID = "story-title";

export function StoryView({ field, glossary }: StoryViewProps) {
  return (
    <article aria-labelledby={TITLE_ID} className="flex flex-col gap-10 pb-6">
      <StoryHeader field={field} titleId={TITLE_ID} />
      <AtAGlance field={field} />
      <CropHistoryCard field={field} glossary={glossary} />
      <FindingsGrid field={field} glossary={glossary} />
    </article>
  );
}
