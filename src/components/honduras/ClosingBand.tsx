// The closing band of /honduras: deep teal, white text, "Same method, any field". Says plainly that
// the method is not tied to Choluteca, and points to the home page and the data page.
// A hairline at the bottom keeps it apart from the footer, which is the same teal. Server-safe.

import Link from "next/link";

import { buttonClass } from "@/components/shared/Button";
import { Icon } from "@/components/shared/Icon";

export function ClosingBand() {
  return (
    <section aria-labelledby="closing-title" className="on-dark mt-24 border-b border-paper/10 bg-teal-deep text-paper">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col items-start justify-between gap-8 px-4 py-14 sm:px-6 md:flex-row md:items-center md:gap-16 md:py-20 lg:px-8">
        <div className="max-w-2xl">
          <p className="eyebrow">Beyond Choluteca</p>
          <h2 id="closing-title" className="mt-3 text-h1">
            Same method, any field
          </h2>
          <p className="mt-5 text-lede text-on-dark-muted">
            Nothing here is specific to this plot. Exo Crop reads NASA satellite data for any point it has data for, and says
            plainly where it has none.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <Link href="/" className={buttonClass("inverse", "lg")}>
            Find your field
            <Icon name="arrowRight" />
          </Link>
          <Link href="/data" className={buttonClass("ghost-inverse", "lg")}>
            Our data
          </Link>
        </div>
      </div>
    </section>
  );
}
