// "What does this mean?": a one-sentence plain explanation of a science term, from
// data/glossary.json. Native <details>, so it works without JavaScript and with a keyboard.

import { Icon } from "@/components/shared/Icon";
import { Tr } from "@/components/shared/LocaleText";
import type { Glossary } from "@/lib/types";

export function WhatDoesThisMean({
  glossary,
  glossaryKey,
  label,
  className = "",
}: {
  glossary: Glossary;
  glossaryKey: string | undefined;
  /** The toggle's words (already translated). Name the term when the card explains one ("What is a cover crop?"). Default: "What does this mean?". */
  label?: string;
  className?: string;
}) {
  const entry = glossaryKey ? glossary[glossaryKey] : undefined;
  if (!entry) return null;
  return (
    <details className={`group text-body ${className}`}>
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-md text-small font-medium tracking-[-0.005em] text-teal hover:underline [&::-webkit-details-marker]:hidden">
        <Icon name="info" size={16} />
        {label ?? <Tr k="shared.whatMeans" />}
        <Icon name="chevronDown" size={16} className="transition-transform duration-150 group-open:rotate-180" />
      </summary>
      <p className="mt-2 rounded-control border-l-2 border-teal bg-teal-soft px-4 py-3 text-body text-loam">
        <span className="font-medium">{entry.term}: </span>
        {entry.plain}
      </p>
    </details>
  );
}
