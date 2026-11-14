// One section of the /data page: a ruled top edge, a left column for the heading (it stays in view
// while a long right column scrolls) and a right column for the content. Every section on the page
// shares these two columns, so the globe, the headings and the lists line up down the page.

import type { ReactNode } from "react";

/** Left column 480 px (the globe's width), right column the rest. */
export const PAGE_COLUMNS = "grid grid-cols-[480px_minmax(0,1fr)] gap-x-12";
/** Right-hand content never runs wider than a comfortable reading column. */
export const CONTENT_WIDTH = "max-w-[880px]";

export function Section({
  id,
  title,
  lede,
  aside,
  children,
}: {
  id: string;
  title: string;
  lede?: ReactNode;
  /** Sits under the lede in the left column, and stays in view with the heading. */
  aside?: ReactNode;
  children: ReactNode;
}) {
  const headingId = `${id}-heading`;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={`${PAGE_COLUMNS} scroll-mt-20 border-t border-loam pt-9`}
    >
      <header className="sticky top-24 self-start">
        <h2 id={headingId} className="max-w-[18ch] text-[34px] leading-[1.1]">
          {title}
        </h2>
        {lede ? <div className="mt-4 max-w-[40ch] text-[17px] leading-[1.5] text-loam-2">{lede}</div> : null}
        {aside}
      </header>
      <div className={`min-w-0 ${CONTENT_WIDTH}`}>{children}</div>
    </section>
  );
}
