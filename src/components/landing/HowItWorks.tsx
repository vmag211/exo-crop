// Landing section "How it works": four steps from orbit to the furrow, joined by one thin teal line.
// Server component, no data. The only numbers are the two product facts ("25 years", "14 days") and
// the step numbers. The pictograms are small hand-drawn-feeling line drawings (56 px, 1.5 px strokes),
// decorative: every step says in words what its picture shows.

import Link from "next/link";
import type { ReactNode } from "react";

import { Icon } from "@/components/shared/Icon";
import { getT } from "@/lib/i18n/server";
import type { MessageKey } from "@/lib/i18n/translate";

/** One 56 px pictogram frame: 1.5 px round strokes in the accent colour. Decorative, so hidden from screen readers. */
function Pictogram({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      width={56}
      height={56}
      viewBox="0 0 56 56"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0 text-teal"
    >
      {children}
    </svg>
  );
}

/** 1. An orbit ring over a field: a satellite finds the place. */
function FindPicture() {
  return (
    <Pictogram>
      {/* The field in perspective, with three furrows. */}
      <path d="M17.5 33.2 L41 33.8 L52.2 47 L5.8 46.6 Z" className="fill-teal-soft" />
      <path d="M23.4 33.4 L17.6 46.8 M29.2 33.6 L29 46.9 M35 33.7 L40.6 47" />
      {/* The orbit, the satellite on it, and the line down to the field. */}
      <ellipse cx="28" cy="16" rx="22" ry="6.5" transform="rotate(-14 28 16)" />
      <circle cx="45.7" cy="8.2" r="2.1" className="fill-teal" />
      <path d="M44.6 11.2 L34.2 31.6" strokeDasharray="1.5 3.3" />
    </Pictogram>
  );
}

/** 2. Stacked year bars: one row per year of the record, some picked out. */
function ReadPicture() {
  return (
    <Pictogram>
      <path d="M6.6 7.4 L7 48.8" />
      <rect x="11" y="8" width="34" height="5.5" rx="2.75" />
      <rect x="11.4" y="16.8" width="24" height="5.5" rx="2.75" className="fill-teal-soft" />
      <rect x="11" y="26.2" width="40" height="5.5" rx="2.75" />
      <rect x="11.3" y="35" width="19" height="5.5" rx="2.75" className="fill-teal-soft" />
      <rect x="11" y="44.2" width="30" height="5.5" rx="2.75" />
    </Pictogram>
  );
}

/** 3. Two season bars: the rotation you grow now, and an alternative with one standout season. */
function ComparePicture() {
  return (
    <Pictogram>
      {/* Fills first, so the outlines sit on top. */}
      <path d="M19.8 13.8 H33 V23.2 H19.8 Z" className="fill-teal-soft" stroke="none" />
      <path d="M6 32.8 H14.8 V42.2 H6 Z" className="fill-teal-soft" stroke="none" />
      <path d="M27.2 32.8 H40.4 V42.2 H27.2 Z" className="fill-teal" stroke="none" />
      <rect x="5" y="13" width="46" height="11" rx="3" />
      <path d="M19.8 13.2 V23.8 M33 13 V24" />
      <rect x="5.2" y="32" width="45.6" height="11" rx="3" />
      <path d="M14.8 32.2 V42.8 M27.2 32 V43 M40.4 32.1 V43" />
    </Pictogram>
  );
}

/** 4. A calendar with one row of days: a few risky ones shaded, one best day marked. */
function PlantPicture() {
  return (
    <Pictogram>
      <rect x="4.5" y="11" width="47" height="36" rx="4.5" />
      <path d="M4.8 20.6 H51.2" />
      <path d="M16.5 7.4 V14.6 M39.5 7.6 V14.4" />
      <circle cx="10" cy="34" r="1.5" />
      <circle cx="17.2" cy="34.1" r="1.5" className="fill-teal-soft" />
      <circle cx="24.4" cy="34" r="1.5" className="fill-teal-soft" />
      <circle cx="31.6" cy="33.9" r="2.7" className="fill-teal" />
      <circle cx="38.8" cy="34.1" r="1.5" />
      <circle cx="46" cy="34" r="1.5" />
    </Pictogram>
  );
}

const STEPS: { title: MessageKey; body: MessageKey; picture: ReactNode }[] = [
  {
    title: "landing.how.step1.title",
    body: "landing.how.step1.body",
    picture: <FindPicture />,
  },
  {
    title: "landing.how.step2.title",
    body: "landing.how.step2.body",
    picture: <ReadPicture />,
  },
  {
    title: "landing.how.step3.title",
    body: "landing.how.step3.body",
    picture: <ComparePicture />,
  },
  {
    title: "landing.how.step4.title",
    body: "landing.how.step4.body",
    picture: <PlantPicture />,
  },
];

export async function HowItWorks() {
  const t = await getT();
  const last = STEPS.length - 1;
  return (
    <section id="how" aria-labelledby="how-heading" className="scroll-mt-20 py-14 md:py-20">
      <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10">
        <p className="text-[14px] font-medium text-teal">{t("landing.nav.how")}</p>
        <h2
          id="how-heading"
          className="mt-3 max-w-[22ch] font-display text-[clamp(1.75rem,1.15rem+2.5vw,2.5rem)] font-semibold leading-[1.06] tracking-[-0.03em] text-loam"
        >
          {t("landing.how.heading")}
        </h2>
        <p className="mt-4 max-w-[34em] text-[18px] leading-relaxed text-loam-2">
          {t("landing.how.lede")}
        </p>

        <ol className="mt-10 grid grid-cols-1 gap-x-10 gap-y-10 sm:grid-cols-2 sm:gap-y-12 md:mt-14 lg:grid-cols-4">
          {STEPS.map((step, i) => (
            <li key={step.title}>
              {/* On a phone the number and the picture share one row above the title; from sm they stack, as before. */}
              <div className="flex items-center gap-4 sm:block">
                {/* Numbered node, then a line that runs on to the next node across the column gap (-mr-10). */}
                <div aria-hidden="true" className="flex items-center">
                  <span className="figure flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-teal bg-cream text-[14px] text-teal">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {i < last ? <span className="-mr-10 hidden h-px flex-1 bg-teal/50 lg:block" /> : null}
                </div>
                <div className="flex sm:mt-6 sm:block md:mt-8">{step.picture}</div>
              </div>
              <h3 className="mt-4 font-display text-[22px] font-semibold leading-tight tracking-[-0.02em] text-loam sm:mt-6">
                {t(step.title)}
              </h3>
              <p className="mt-2 text-[16px] leading-relaxed text-loam-2 sm:mt-3">{t(step.body)}</p>
            </li>
          ))}
        </ol>

        <Link
          href="/data"
          className="group mt-10 inline-flex items-center gap-2 rounded-sm text-[16px] font-medium text-teal underline decoration-teal/40 underline-offset-4 transition-colors duration-150 hover:decoration-teal sm:mt-14"
        >
          {t("landing.how.dataLink")}
          <Icon name="arrowRight" className="transition-transform duration-150 group-hover:translate-x-0.5" />
        </Link>
      </div>
    </section>
  );
}
