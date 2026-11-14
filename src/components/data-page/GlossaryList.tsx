// Science terms in plain words, straight from data/glossary.json, so the page and the
// "What does this mean?" panels in the app always say the same thing.

import { EmptyState } from "@/components/shared/States";
import type { Glossary } from "@/lib/types";

export function GlossaryList({ glossary }: { glossary: Glossary }) {
  const entries = Object.entries(glossary)
    .map(([key, value]) => ({ key, term: value?.term, plain: value?.plain }))
    .filter((e): e is { key: string; term: string; plain: string } => typeof e.term === "string" && typeof e.plain === "string")
    .sort((a, b) => a.term.localeCompare(b.term, "en"));

  if (entries.length === 0) {
    return <EmptyState>The glossary file has no terms in it, so there is nothing to list here yet.</EmptyState>;
  }

  return (
    <dl className="divide-y divide-line border-y border-line">
      {entries.map((e) => (
        <div key={e.key} id={`term-${e.key}`} className="grid grid-cols-[190px_minmax(0,1fr)] gap-x-6 py-4">
          <dt className="font-display text-[18px] font-semibold leading-snug tracking-tight text-loam">{e.term}</dt>
          <dd className="max-w-[62ch] text-[15px] leading-[1.55] text-loam-2">{e.plain}</dd>
        </div>
      ))}
    </dl>
  );
}
