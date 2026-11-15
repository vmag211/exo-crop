"use client";

// Small pills that say where a field's numbers come from: "Live analysis" for a field analysed on
// demand from public services, "Sample data" for placeholder numbers. A client component only to read
// the language; its props are plain data, so Server Components render it as before.

import type { FieldInfo } from "@/components/shared/fieldMeta";
import { useT } from "@/lib/i18n/client";

const PILL = "inline-flex h-7 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[13px] font-medium leading-none";

/**
 * "Live analysis" (teal, white text, a small pulsing dot) and/or "Sample data" (dashed wheat
 * outline on white). A field that is both shows both; a plain frozen field shows nothing.
 */
export function FieldTag({ info, className = "" }: { info: FieldInfo; className?: string }) {
  const t = useT();
  if (!info.live && !info.sample) return null;
  return (
    <span className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      {info.live ? (
        <span className={`${PILL} bg-teal text-paper`}>
          <span aria-hidden className="relative flex size-2">
            <span className="absolute inline-flex size-full rounded-full bg-paper opacity-70 motion-safe:animate-ping" />
            <span className="relative inline-flex size-2 rounded-full bg-paper" />
          </span>
          {t("shared.tag.live")}
        </span>
      ) : null}
      {info.sample ? <span className={`${PILL} border border-dashed border-wheat bg-paper text-loam-2`}>{t("shared.tag.sample")}</span> : null}
    </span>
  );
}
