// Science terms in plain words, straight from data/glossary.json, so the page and the
// "What does this mean?" panels in the app always say the same thing. Two columns of small type,
// read down the first column and then down the second.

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
    <dl className="columns-2 gap-x-12">
      {entries.map((e) => (
        <div key={e.key} id={`term-${e.key}`} className="break-inside-avoid border-t border-line py-4">
          <dt className="text-small font-semibold tracking-[-0.01em] text-loam">{e.term}</dt>
          <dd className="mt-1 text-small text-loam-2">{e.plain}</dd>
        </div>
      ))}
    </dl>
  );
}
