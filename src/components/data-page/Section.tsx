// One section of the /data page: a hairline top edge, a left column for the heading (it stays in view
// while a long right column scrolls) and a right column for the content. Every section on the page
// shares these two columns, so the headings and the lists line up down the page. A `wide` section
// (the live-services table) stacks instead: the heading and its sentence on top, the content full width.

import type { ReactNode } from "react";

/** Left column for the heading, right column for the content. */
export const PAGE_COLUMNS = "grid grid-cols-1 gap-x-14 gap-y-6 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)]";
/** Right-hand content never runs wider than a comfortable reading column. */
export const CONTENT_WIDTH = "max-w-[1080px]";

export function Section({
  id,
  eyebrow,
  title,
  lede,
  aside,
  wide = false,
  children,
}: {
  id: string;
  /** Small mono label above the title, e.g. "NASA". */
  eyebrow?: string;
  title: string;
  lede?: ReactNode;
  /** Sits under the lede in the left column, and stays in view with the heading. */
  aside?: ReactNode;
  /** Stack the heading above full-width content instead of beside it. */
  wide?: boolean;
  children: ReactNode;
}) {
  const headingId = `${id}-heading`;
  const heading = (
    <>
      {eyebrow ? <p className="eyebrow mb-3">{eyebrow}</p> : null}
      <h2 id={headingId} className="text-h2">
        {title}
      </h2>
    </>
  );

  if (wide) {
    return (
      <section id={id} aria-labelledby={headingId} className="scroll-mt-20 border-t border-line pt-10">
        <header className="grid grid-cols-1 items-end gap-x-14 gap-y-4 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)]">
          <div>{heading}</div>
          {lede ? <div className="max-w-[62ch] text-lede text-loam-2">{lede}</div> : null}
        </header>
        <div className="mt-9">{children}</div>
      </section>
    );
  }

  return (
    <section id={id} aria-labelledby={headingId} className={`${PAGE_COLUMNS} scroll-mt-20 border-t border-line pt-10`}>
      <header className="self-start lg:sticky lg:top-24">
        {heading}
        {lede ? <div className="mt-4 max-w-[34ch] text-body text-loam-2">{lede}</div> : null}
        {aside}
      </header>
      <div className={`min-w-0 ${CONTENT_WIDTH}`}>{children}</div>
    </section>
  );
}
