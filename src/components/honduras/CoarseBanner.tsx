// The honesty band right under the hero: on cream, with a wheat rule on the left. The headline states
// the assumption once (maize every year); the paragraph under it gives the reason from the field
// file's cropHistoryNote (no field-level crop record outside the United States), and, while the
// file is marked as placeholder numbers (_meta.mock), says that too. Server-safe.

export function CoarseBanner({ note, sample }: { note: string; sample: boolean }) {
  return (
    <section aria-label="About these figures" className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8 pt-12">
      <div className="max-w-3xl border-l-4 border-wheat py-1 pl-6">
        <p className="eyebrow">Read this first</p>
        <p className="mt-2 text-h4 text-loam">We assume maize every year</p>
        <p className="mt-1.5 text-body text-loam-2">{note}</p>
        {sample ? (
          <p className="mt-3 text-body text-loam-2">
            <span className="font-medium text-loam">Sample values:</span> placeholders until the final NASA data run.
          </p>
        ) : null}
      </div>
    </section>
  );
}
