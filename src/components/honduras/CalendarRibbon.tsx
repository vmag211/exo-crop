// A slim 12-month ribbon across the top of "A year in the dry corridor". Each numbered dot is a step
// of the story and sits in the months its finding is about. The months are read from the data
// (see findingMonths.ts): a step with no month in its chart or headline is simply not marked.
// Server-safe. Dots link to their step further down the page.

import { MONTH_LONG, MONTH_SHORT } from "@/components/honduras/findingMonths";

export type RibbonStep = {
  step: number;
  /** Anchor of the step's chapter on the page. */
  anchor: string;
  /** The finding's own headline, kept as the dot's tooltip and screen-reader name. */
  headline: string;
  /** 0 = January ... 11 = December. */
  months: number[];
  /** Where the months were read from: a filled dot for the chart's own months, an outlined one for the headline's. */
  basis: "chart" | "headline";
};

const pad = (n: number) => String(n).padStart(2, "0");

export function CalendarRibbon({ steps }: { steps: RibbonStep[] }) {
  return (
    <figure className="m-0">
      <ol aria-label="The year, January to December" className="m-0 grid list-none grid-cols-12 gap-1.5 p-0">
        {MONTH_SHORT.map((short, month) => {
          const here = steps.filter((s) => s.months.includes(month));
          return (
            <li
              key={short}
              aria-label={
                here.length > 0
                  ? `${MONTH_LONG[month]}: ${here.map((s) => `step ${s.step}`).join(", ")}`
                  : `${MONTH_LONG[month]}: no step`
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
                    aria-label={`Step ${s.step}: ${s.headline}`}
                    className={`figure grid h-6 min-w-6 place-items-center rounded-full border border-teal px-1 text-[11px] font-medium leading-none no-underline ${
                      s.basis === "chart"
                        ? "bg-teal text-paper hover:bg-teal-deep"
                        : "bg-paper text-teal hover:bg-teal-soft"
                    }`}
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
        A numbered dot sits in the months its step is about. A filled dot means the months come from the step&rsquo;s own
        chart; an outlined dot means the chart has no months, so they are the months its headline names. A step with neither
        is not marked.
      </figcaption>
    </figure>
  );
}
