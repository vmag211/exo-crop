// Small pills that say where a field's numbers come from: "Live analysis" for a field analysed on
// demand from public services, "Sample data" for placeholder numbers. Server-safe (no hooks).

import type { FieldInfo } from "@/components/shared/fieldMeta";

const PILL = "inline-flex h-7 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[13px] font-medium leading-none";

/**
 * "Live analysis" (teal, white text, a small pulsing dot) and/or "Sample data" (dashed wheat
 * outline on white). A field that is both shows both; a plain frozen field shows nothing.
 */
export function FieldTag({ info, className = "" }: { info: FieldInfo; className?: string }) {
  if (!info.live && !info.sample) return null;
  return (
    <span className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      {info.live ? (
        <span className={`${PILL} bg-teal text-paper`}>
          <span aria-hidden className="relative flex size-2">
            <span className="absolute inline-flex size-full rounded-full bg-paper opacity-70 motion-safe:animate-ping" />
            <span className="relative inline-flex size-2 rounded-full bg-paper" />
          </span>
          Live analysis
        </span>
      ) : null}
      {info.sample ? <span className={`${PILL} border border-dashed border-wheat bg-paper text-loam-2`}>Sample data</span> : null}
    </span>
  );
}
