// A slim 12-month ribbon across the top of "A year in the dry corridor". Each numbered dot is a step
// of the story and sits in the months its finding is about. The months are read from the data
// (see findingMonths.ts): a step with no month in its chart or headline is simply not marked.
// Server-safe. Dots link to their step further down the page.

import { monthLong, monthShort } from "@/components/shared/seasons";
import { getLocale, getT } from "@/lib/i18n/server";

export type RibbonStep = {
  step: number;
  /** Anchor of the step's chapter on the page. */
  anchor: string;
  /** The finding's own headline, kept as the dot's tooltip and screen-reader name. */
  headline: string;
  /** 0 = January ... 11 = December. */
  months: number[];
  /** Where the months were read from (the chart's own data or the headline). Kept on the data; every dot is drawn the same. */
  basis: "chart" | "headline";
};

const pad = (n: number) => String(n).padStart(2, "0");

export async function CalendarRibbon({ steps }: { steps: RibbonStep[] }) {
  const locale = await getLocale();
  const t = await getT();
  const MONTH_SHORT = monthShort(locale);
  const MONTH_LONG = monthLong(locale);
  return (
    <figure className="m-0">
      <ol aria-label={t("honduras.ribbon.aria")} className="m-0 grid list-none grid-cols-4 gap-1.5 p-0 sm:grid-cols-6 lg:grid-cols-12">
        {MONTH_SHORT.map((short, month) => {
          const here = steps.filter((s) => s.months.includes(month));
          return (
            <li
              key={short}
              aria-label={
                here.length > 0
                  ? t("honduras.ribbon.month", {
                      month: MONTH_LONG[month],
                      steps: here.map((s) => t("honduras.ribbon.step", { n: s.step })).join(", "),
                    })
                  : t("honduras.ribbon.none", { month: MONTH_LONG[month] })
              }
              className={`flex min-h-[72px] flex-col justify-between rounded-control border px-2.5 pb-2.5 pt-2 ${
                here.length > 0 ? "border-sage bg-teal-soft" : "border-line bg-paper/60"
              }`}
            >
              <span aria-hidden="true" className="eyebrow">
                {short}
              </span>
              <span className="mt-2 flex min-h-6 flex-wrap gap-1">
                {here.map((s) => (
                  <a
                    key={s.step}
                    href={`#${s.anchor}`}
                    title={s.headline}
                    aria-label={t("honduras.ribbon.stepLabel", { n: s.step, headline: s.headline })}
                    className="figure relative grid h-6 min-w-6 place-items-center pointer-coarse:before:absolute pointer-coarse:before:-inset-2.5 pointer-coarse:before:content-[''] rounded-full border border-teal bg-teal px-1 text-[11px] font-medium leading-none text-paper no-underline hover:bg-teal-deep"
                  >
                    {pad(s.step)}
                  </a>
                ))}
              </span>
            </li>
          );
        })}
      </ol>
      <figcaption className="mt-3 max-w-3xl text-caption text-muted">
        {t("honduras.ribbon.caption")}
      </figcaption>
    </figure>
  );
}
