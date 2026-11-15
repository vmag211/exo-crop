// The landing hero: a dark teal section with white type on the left and the interactive Earth on the
// right. The page below it is cream. Server component: it renders the client Globe and nothing else
// that moves. Every figure in the quiet fact row (the example count and the first year of the NASA
// records) is read from the frozen field files by the page and passed in; a fact with no figure behind
// it is left out rather than shown as "0".

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { Globe, type GlobeMarker } from "@/components/globe/Globe";
import { buttonClass } from "@/components/shared/Button";
import { Icon } from "@/components/shared/Icon";
import { getT } from "@/lib/i18n/server";
import type { TFunction } from "@/lib/i18n/translate";

/** Both Americas, so the Carolinas and Choluteca start in view. The globe drifts west from here. */
const HERO_FOCUS = { lat: 22, lon: -58 };

/** A visible ring on the dark teal: white, offset so it clears the control. */
const RING = "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper";

const GLOW =
  "radial-gradient(closest-side, color-mix(in srgb, var(--color-teal) 45%, transparent) 0%, " +
  "color-mix(in srgb, var(--color-teal) 22%, transparent) 48%, " +
  "color-mix(in srgb, var(--color-teal) 6%, transparent) 78%, transparent 100%)";

/** A very faint dot field over the whole section, fading out toward the left (behind the type). */
const DOT_FIELD: CSSProperties = {
  backgroundImage: "radial-gradient(circle at 1px 1px, color-mix(in srgb, var(--color-paper) 11%, transparent) 1px, transparent 1.5px)",
  backgroundSize: "28px 28px",
  maskImage: "radial-gradient(ellipse 62% 78% at 74% 50%, #000 0%, transparent 100%)",
  WebkitMaskImage: "radial-gradient(ellipse 62% 78% at 74% 50%, #000 0%, transparent 100%)",
};

const RING_FADE: CSSProperties = {
  maskImage: "radial-gradient(closest-side, #000 58%, transparent 100%)",
  WebkitMaskImage: "radial-gradient(closest-side, #000 58%, transparent 100%)",
};

/**
 * Two thin orbits and a satellite around the globe. Drawn on a 1000 unit square that is 168% of the
 * globe's frame and centred on it, so it follows the globe at every size. Decorative only.
 */
function Orbits() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1000 1000"
      fill="none"
      style={RING_FADE}
      className="pointer-events-none absolute left-1/2 top-1/2 w-[168%] -translate-x-1/2 -translate-y-1/2"
    >
      <g transform="rotate(-18 500 500)" stroke="var(--color-paper)" strokeOpacity="0.15" strokeWidth="1">
        <ellipse cx="500" cy="500" rx="470" ry="190" vectorEffect="non-scaling-stroke" />
        <ellipse cx="500" cy="500" rx="470" ry="300" strokeDasharray="2 7" vectorEffect="non-scaling-stroke" />
        <circle cx="802" cy="354" r="5" fill="var(--color-wheat)" stroke="none" />
        <circle cx="802" cy="354" r="13" stroke="var(--color-wheat)" strokeOpacity="0.35" vectorEffect="non-scaling-stroke" />
      </g>
    </svg>
  );
}

/**
 * The quiet row under the buttons: only facts that came from the data. The example count is the length
 * of the field index, the start year is the first year of the NASA records the field files cite, and a
 * fact with nothing behind it (0 fields, no year) is left out rather than shown as "0" or a guess.
 */
function Facts({ fieldCount, recordsSince, t }: { fieldCount: number; recordsSince: number | null; t: TFunction }) {
  const items: ReactNode[] = [];
  if (fieldCount > 0) {
    items.push(
      <span key="fields">
        <span className="figure text-[15px] font-medium text-paper">{fieldCount}</span>{" "}
        {fieldCount === 1 ? t("landing.hero.exampleField.one") : t("landing.hero.exampleField.other")}
      </span>,
    );
  }
  if (typeof recordsSince === "number") {
    items.push(
      <span key="since">
        {t("landing.hero.recordsSince")} <span className="figure text-[15px] font-medium text-paper">{recordsSince}</span>
      </span>,
    );
  }
  // Any point on land can be a field, so the examples are not the limit. Plain text: no number to cite.
  items.push(<span key="any">{t("landing.hero.anySpot")}</span>);
  return (
    <ul className="mt-10 flex items-center gap-5 text-[14px] text-paper/70">
      {items.map((item, i) => (
        <li key={i} className="flex items-center gap-5">
          {i > 0 ? <span aria-hidden="true" className="h-4 w-px bg-paper/25" /> : null}
          {item}
        </li>
      ))}
    </ul>
  );
}

export async function Hero({
  markers,
  exampleHref,
  fieldCount,
  recordsSince,
}: {
  markers: GlobeMarker[];
  /** Where "Fly to an example field" goes, or null when no example is loaded (the button is left out). */
  exampleHref: string | null;
  /** How many example fields the index lists (the first fact). 0 leaves it out. */
  fieldCount: number;
  /** First year of the NASA records the field files cite, or null when none could be read (the fact is left out). */
  recordsSince: number | null;
}) {
  const t = await getT();
  return (
    <section
      id="top"
      aria-labelledby="hero-heading"
      className="relative isolate min-h-[max(100svh,700px)] overflow-hidden bg-teal-deep text-paper"
    >
      {/* Background: a dot field, drawn with CSS only. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10" style={DOT_FIELD} />

      <div className="relative mx-auto grid min-h-[max(100svh,700px)] w-full max-w-[1440px] grid-cols-12 items-center gap-x-6 px-10 pb-12 pt-20">
        {/* Left: the promise. */}
        <div className="relative z-10 col-span-5 flex flex-col">
          <p className="text-[14px] font-medium text-teal-soft">
            {t("landing.hero.eyebrow")}
          </p>
          {/*
            Three set lines. text-wrap: balance cannot make line 1 "Choose a better": it shrinks the box to the
            narrowest width that still gives three lines, which is the "Choose a / better rotation / for your
            field." break we are leaving. So the lines are explicit and unbreakable; the sentence still reads
            as one in the accessibility tree. At 72 px the longest line is about 511 px, which fits the 5-column
            text area from 1200 px up, and spills into the empty gutter before the globe if the column is narrower.
          */}
          <h1
            id="hero-heading"
            className="mt-6 whitespace-nowrap font-display text-[72px] font-semibold leading-[1.02] tracking-[-0.035em] text-paper"
          >
            {t("landing.hero.line1")} <br />
            {t("landing.hero.line2")} <br />
            {t("landing.hero.line3")}
          </h1>
          <p className="mt-7 max-w-[30em] text-[20px] leading-[1.5] text-paper/80">
            {t("landing.hero.lede")}
          </p>
          <p className="mt-8 font-display text-[22px] font-semibold leading-snug tracking-[-0.015em] text-paper">
            {t("landing.hero.tagline")} <span className="text-wheat">{t("landing.hero.taglineAccent")}</span>
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-3">
            <a href="#find" className={buttonClass("inverse", "lg")}>
              {t("landing.nav.find")}
              <Icon name="arrowRight" />
            </a>
            {exampleHref ? (
              <Link href={exampleHref} className={buttonClass("ghost-inverse", "lg")}>
                {t("landing.hero.flyExample")}
              </Link>
            ) : null}
          </div>

          <Facts fieldCount={fieldCount} recordsSince={recordsSince} t={t} />
        </div>

        {/* Right: the Earth, on a soft teal glow, a little past the content edge. */}
        <div className="col-span-7 flex min-w-0 justify-end">
          <div className="relative -mr-6 w-[min(78svh,760px,calc(100%_+_24px))]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[185%] -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ background: GLOW }}
            />
            <Orbits />
            <Globe
              className="relative"
              markers={markers}
              focus={HERO_FOCUS}
              tone="dark"
              autoTurn="until-touched"
              pickSpots
              caption={false}
            />
          </div>
        </div>
      </div>

      {/* Bottom: a scroll cue in the middle, and what the globe does at the right. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-14 z-10">
        <div className="mx-auto grid w-full max-w-[1440px] grid-cols-[1fr_auto_1fr] items-end px-10">
          <span aria-hidden="true" />
          <a
            href="#how"
            className={`pointer-events-auto flex flex-col items-center gap-1 rounded-sm text-[14px] text-paper/85 no-underline transition-colors duration-150 hover:text-paper ${RING}`}
          >
            {t("landing.hero.seeHow")}
            <span className="exo-bob">
              <Icon name="chevronDown" />
            </span>
          </a>
          <p className="justify-self-end pr-14 text-right text-[13px] leading-[1.45] text-paper/80 [text-wrap:balance]">
            {t("landing.hero.globeHint")}
          </p>
        </div>
      </div>

      {/* The chevron bobs a few pixels; the global reduced-motion rule (and motion-reduce here) keeps it still. */}
      <style>{`
        @keyframes exo-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(5px); } }
        .exo-bob { display: inline-flex; animation: exo-bob 2.6s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .exo-bob { animation: none; } }
      `}</style>
    </section>
  );
}
