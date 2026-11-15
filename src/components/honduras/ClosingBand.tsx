// The closing band of /honduras: deep teal, white text, "Same method, any field". Says plainly that
// the method is not tied to Choluteca, and points to the home page and the data page.
// A hairline at the bottom keeps it apart from the footer, which is the same teal. Server-safe.

import Link from "next/link";

import { buttonClass } from "@/components/shared/Button";
import { Icon } from "@/components/shared/Icon";
import { getT } from "@/lib/i18n/server";

export async function ClosingBand() {
  const t = await getT();
  return (
    <section aria-labelledby="closing-title" className="on-dark mt-24 border-b border-paper/10 bg-teal-deep text-paper">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col items-start justify-between gap-8 px-4 py-14 sm:px-6 md:flex-row md:items-center md:gap-16 md:py-20 lg:px-8">
        <div className="max-w-2xl">
          <p className="eyebrow">{t("honduras.closing.eyebrow")}</p>
          <h2 id="closing-title" className="mt-3 text-h1">
            {t("honduras.closing.title")}
          </h2>
          <p className="mt-5 text-lede text-on-dark-muted">{t("honduras.closing.body")}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <Link href="/" className={buttonClass("inverse", "lg")}>
            {t("honduras.closing.find")}
            <Icon name="arrowRight" />
          </Link>
          <Link href="/data" className={buttonClass("ghost-inverse", "lg")}>
            {t("honduras.closing.data")}
          </Link>
        </div>
      </div>
    </section>
  );
}
