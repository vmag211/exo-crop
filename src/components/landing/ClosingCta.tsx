// Closing call to action for the landing page. Two columns on one wide teal-deep band, so the page
// ends on the same dark teal it opened with: the claim on the left, the actions on the right. "#find"
// is an in-page anchor, so it stays a plain <a>; every route goes through next/link.

import Link from "next/link";
import { buttonClass } from "@/components/shared/Button";
import { Icon } from "@/components/shared/Icon";
import { getT } from "@/lib/i18n/server";

export async function ClosingCta({ exampleHref }: { exampleHref: string | null }) {
  const t = await getT();
  return (
    <section aria-labelledby="cta-heading" className="py-14 md:py-20">
      <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10">
        <div className="flex flex-col items-start justify-between gap-10 rounded-[28px] bg-teal-deep px-6 py-10 text-paper sm:px-10 sm:py-12 md:flex-row md:items-center md:gap-16 lg:px-14 lg:py-16">
          <div className="flex max-w-[640px] flex-col gap-5">
            <h2
              id="cta-heading"
              className="max-w-[16ch] font-display text-[clamp(1.875rem,1.2rem+2.8vw,2.75rem)] font-semibold leading-[1.05] tracking-[-0.03em] text-paper"
            >
              {t("landing.cta.heading")}
            </h2>
            <p className="text-[18px] leading-[1.55] text-paper/80">
              {t("landing.cta.body")}
            </p>
          </div>

          <div className="flex w-full shrink-0 flex-col gap-3 md:max-w-[300px]">
            <a href="#find" className={buttonClass("inverse", "md", "w-full")}>
              {t("landing.nav.find")}
              <Icon name="arrowRight" size={20} />
            </a>
            {exampleHref ? (
              <Link href={exampleHref} className={buttonClass("ghost-inverse", "md", "w-full")}>
                {t("landing.cta.example")}
              </Link>
            ) : null}
            <Link
              href="/data"
              className="mt-2 inline-flex items-center justify-center gap-2 self-center rounded-sm text-[15px] font-medium text-paper/85 no-underline underline-offset-4 hover:text-paper hover:underline focus-visible:outline-paper"
            >
              {t("landing.nav.data")}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
