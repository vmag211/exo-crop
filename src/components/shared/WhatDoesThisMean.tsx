// "What does this mean?": a one-sentence plain explanation of a science term, from
// data/glossary.json. Native <details>, so it works without JavaScript and with a keyboard.

import { Icon } from "@/components/shared/Icon";
import type { Glossary } from "@/lib/types";

export function WhatDoesThisMean({
  glossary,
  glossaryKey,
  className = "",
}: {
  glossary: Glossary;
  glossaryKey: string | undefined;
  className?: string;
}) {
  const entry = glossaryKey ? glossary[glossaryKey] : undefined;
  if (!entry) return null;
  return (
    <details className={`group text-[15px] ${className}`}>
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-md font-medium text-field-green hover:underline [&::-webkit-details-marker]:hidden">
        <Icon name="info" size={16} />
        What does this mean?
        <Icon name="chevronDown" size={16} className="transition-transform duration-150 group-open:rotate-180" />
      </summary>
      <p className="mt-2 rounded-lg bg-sage-soft px-3.5 py-3 text-loam">
        <span className="font-medium">{entry.term}: </span>
        {entry.plain}
      </p>
    </details>
  );
}
