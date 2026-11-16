// Science terms in plain words, straight from data/glossary.json, so the page and the
// "What does this mean?" panels in the app always say the same thing. Two columns of small type from the
// `sm` breakpoint (one on a phone, where two columns would be about 150 px wide), read down the first column
// and then down the second.

import { EmptyState } from "@/components/shared/States";
import { intlTag } from "@/lib/i18n/locales";
import { getLocale, getT } from "@/lib/i18n/server";
import type { Glossary } from "@/lib/types";

export async function GlossaryList({ glossary }: { glossary: Glossary }) {
  const locale = await getLocale();
  const t = await getT();
  const entries = Object.entries(glossary)
    .map(([key, value]) => ({ key, term: value?.term, plain: value?.plain }))
    .filter((e): e is { key: string; term: string; plain: string } => typeof e.term === "string" && typeof e.plain === "string")
    .sort((a, b) => a.term.localeCompare(b.term, intlTag(locale)));

  if (entries.length === 0) {
    return <EmptyState>{t("dataPage.glossary.empty")}</EmptyState>;
  }

  return (
    <dl className="columns-1 gap-x-12 sm:columns-2">
      {entries.map((e) => (
        <div key={e.key} id={`term-${e.key}`} className="break-inside-avoid border-t border-line py-4">
          <dt className="text-small font-semibold tracking-[-0.01em] text-loam">{e.term}</dt>
          <dd className="mt-1 text-small text-loam-2">{e.plain}</dd>
        </div>
      ))}
    </dl>
  );
}
