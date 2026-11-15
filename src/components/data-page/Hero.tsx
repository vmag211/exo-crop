// The deep teal band at the top of /data: eyebrow, the page title, one paragraph on what Exo Crop reads,
// the facts in large white mono, and the globe. White text on teal-deep (`on-dark` makes links white too).

import type { ReactNode } from "react";

import { Icon } from "@/components/shared/Icon";
import { getT } from "@/lib/i18n/server";

export type Fact = { label: string; value: string };

export async function Hero({
  lede,
  facts,
  sampleNote,
  globe,
}: {
  lede: ReactNode;
  facts: readonly Fact[];
  /** Shown under the facts while the field files hold sample numbers. */
  sampleNote?: ReactNode;
  globe: ReactNode;
}) {
  const t = await getT();
  return (
    <section aria-labelledby="data-heading" className="on-dark bg-teal-deep">
      <div className="mx-auto grid w-full max-w-[1600px] grid-cols-[minmax(0,1fr)_460px] items-center gap-x-16 px-8 pb-20 pt-16">
        <div className="min-w-0">
          <p className="eyebrow">{t("dataPage.hero.eyebrow")}</p>
          <h1 id="data-heading" className="mt-4 text-display">
            {t("dataPage.hero.title")}
          </h1>
          <p className="mt-6 max-w-[32em] text-lede text-on-dark-muted">{lede}</p>

          <dl className="mt-12 flex flex-wrap gap-x-12 gap-y-6 border-t border-paper/15 pt-7">
            {facts.map((fact) => (
              <div key={fact.label}>
                <dt className="text-caption font-medium text-on-dark-muted">{fact.label}</dt>
                <dd className="figure mt-2.5 whitespace-nowrap text-[32px] font-medium leading-none text-paper">
                  {fact.value}
                </dd>
              </div>
            ))}
          </dl>

          {sampleNote ? (
            <p className="mt-7 flex max-w-[60ch] items-start gap-2.5 text-small text-on-dark-muted">
              <Icon name="info" className="mt-[2px]" />
              <span>{sampleNote}</span>
            </p>
          ) : null}
        </div>
        <div className="justify-self-end">{globe}</div>
      </div>
    </section>
  );
}
