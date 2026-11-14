// The sky-tinted honesty banner at the top of /honduras: coarser estimate, no field-level crop
// history. The explanation under it is the cropHistoryNote written in the data file.
// Server-safe.

import { Icon } from "@/components/shared/Icon";

export function CoarseBanner({ note, placeholder = false }: { note?: string; placeholder?: boolean }) {
  return (
    <section
      aria-label="About this estimate"
      className="flex items-start gap-4 rounded-card border border-sky bg-[color-mix(in_srgb,var(--color-sky)_14%,var(--color-paper))] px-6 py-5 text-loam"
    >
      <span
        aria-hidden="true"
        className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full border border-sky bg-[color-mix(in_srgb,var(--color-sky)_22%,var(--color-paper))]"
      >
        <Icon name="info" size={20} />
      </span>
      <div className="min-w-0">
        <p className="font-display text-[20px] font-semibold leading-snug tracking-tight">
          Coarser estimate: no field-level crop history here.
        </p>
        {note ? <p className="mt-1 max-w-3xl text-[16px] text-loam-2">{note}</p> : null}
        {placeholder ? (
          <p className="mt-2 max-w-3xl text-[14px] text-loam-2">
            The figures on this page are placeholders: the data file has not yet been replaced by output from the
            data pipeline.
          </p>
        ) : null}
      </div>
    </section>
  );
}
