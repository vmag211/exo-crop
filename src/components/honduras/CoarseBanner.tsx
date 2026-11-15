// The honesty band right under the hero: on cream, with a wheat rule on the left. The headline states
// the assumption once (maize every year); the paragraph under it gives the reason from the field
// file's cropHistoryNote (no field-level crop record outside the United States), and, while the
// file is marked as placeholder numbers (_meta.mock), says that too. Server-safe.

import { getT } from "@/lib/i18n/server";

export async function CoarseBanner({ note, sample }: { note: string; sample: boolean }) {
  const t = await getT();
  return (
    <section aria-label={t("honduras.banner.aria")} className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8 pt-12">
      <div className="max-w-3xl border-l-4 border-wheat py-1 pl-6">
        <p className="eyebrow">{t("honduras.banner.eyebrow")}</p>
        <p className="mt-2 text-h4 text-loam">{t("honduras.banner.title")}</p>
        <p className="mt-1.5 text-body text-loam-2">{note}</p>
        {sample ? (
          <p className="mt-3 text-body text-loam-2">
            <span className="font-medium text-loam">{t("honduras.banner.sample.lead")}</span>{" "}
            {t("honduras.banner.sample.body")}
          </p>
        ) : null}
      </div>
    </section>
  );
}
