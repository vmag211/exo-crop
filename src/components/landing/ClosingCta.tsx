// Closing call to action for the landing page. Two columns on one wide white card: the claim on
// the left, the actions on the right. "#find" is an in-page anchor, so it stays a plain <a>; every
// route goes through next/link.

import Link from "next/link";
import { buttonClass } from "@/components/shared/Button";
import { CARD_CLASS } from "@/components/shared/Card";
import { Icon } from "@/components/shared/Icon";

export function ClosingCta({ exampleHref }: { exampleHref: string | null }) {
  return (
    <section aria-labelledby="cta-heading" className="py-24">
      <div className="mx-auto w-full max-w-[1280px] px-10">
        <div className={`${CARD_CLASS} flex items-center justify-between gap-16 px-14 py-16`}>
          <div className="flex max-w-[640px] flex-col gap-5">
            <h2
              id="cta-heading"
              className="max-w-[16ch] font-display text-[44px] font-semibold leading-[1.05] tracking-[-0.03em] text-loam"
            >
              Your field has a story. Read it before you plant.
            </h2>
            <p className="text-[18px] leading-[1.55] text-loam-2">
              Exo Crop suggests options from NASA and USDA data. You and your extension agent make the call.
            </p>
          </div>

          <div className="flex w-full max-w-[300px] shrink-0 flex-col gap-3">
            <a href="#find" className={buttonClass("primary", "md", "w-full")}>
              Find your field
              <Icon name="arrowRight" size={20} />
            </a>
            {exampleHref ? (
              <Link href={exampleHref} className={buttonClass("secondary", "md", "w-full")}>
                Open an example field
              </Link>
            ) : null}
            <Link
              href="/data"
              className="mt-2 inline-flex items-center justify-center gap-2 self-center text-[15px] font-medium text-teal underline-offset-4 hover:underline"
            >
              Read about our data
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
