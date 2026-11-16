// The top bar over the dark hero: the Exo Crop mark in white, three links and a small outlined
// "Find your field" button. It sits on top of the hero (absolute) and scrolls away with it; the
// StickyBar takes over once the hero is out of view. Server component: it has no state.
// The optional account control (a client component) sits last in the bar, after the language switch.
// Below 1024 px the links, the button and the account control fold into LandingMenu; the mark and the
// language switch stay in the bar.

import Link from "next/link";

import { AccountControl } from "@/components/auth/AccountControl";
import { LanguageToggle } from "@/components/i18n/LanguageToggle";
import { LandingMenu } from "@/components/landing/LandingMenu";
import { getT } from "@/lib/i18n/server";

/** Visible focus on the dark hero: a white ring, offset so it clears the text. */
const FOCUS = "rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper";
const LINK = `text-[15px] font-medium text-paper/75 no-underline transition-colors duration-150 hover:text-paper ${FOCUS}`;

/**
 * The wordmark from shared/Wordmark.tsx, redrawn for a dark section: the same orbit ring over three
 * furrows, but the ring and the type are white (text-paper) because the shared one hard-codes text-loam.
 */
function WhiteWordmark() {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap font-display text-[20px] font-semibold tracking-tight text-paper">
      <svg aria-hidden="true" width={28} height={28} viewBox="0 0 32 32" fill="none" strokeLinecap="round">
        <circle cx="16" cy="16" r="13" stroke="currentColor" strokeWidth="1.8" />
        <path d="M7.5 19.5c5.5-3.2 11.5-3.2 17 0" stroke="var(--color-teal-soft)" strokeWidth="1.8" />
        <path d="M9.5 23.500c4.3-2.3 8.7-2.3 13 0" stroke="var(--color-sage)" strokeWidth="1.8" />
        <path d="M6.5 15c6.3-3.8 12.7-3.8 19 0" stroke="var(--color-wheat)" strokeWidth="1.8" />
        <circle cx="23.5" cy="6.5" r="2.2" fill="var(--color-wheat)" />
      </svg>
      Exo Crop
    </span>
  );
}

export async function LandingNav() {
  const t = await getT();
  return (
    <header className="absolute inset-x-0 top-0 z-20">
      <div className="mx-auto flex h-20 w-full max-w-[1440px] items-center justify-between px-4 sm:px-6 md:px-10">
        <Link href="/" aria-label={t("landing.nav.homeLabel")} className={`shrink-0 no-underline ${FOCUS}`}>
          <WhiteWordmark />
        </Link>

        <nav aria-label={t("landing.nav.mainLabel")} className="flex items-center gap-2 lg:gap-9">
          <a href="#how" className={`${LINK} hidden lg:inline`}>
            {t("landing.nav.how")}
          </a>
          <a href="#honduras" className={`${LINK} hidden lg:inline`}>
            {t("landing.nav.honduras")}
          </a>
          <Link href="/data" className={`${LINK} hidden lg:inline`}>
            {t("landing.nav.data")}
          </Link>
          <a
            href="#find"
            className="hidden h-10 items-center rounded-control border border-paper/40 px-4 text-[15px] font-medium text-paper no-underline transition-colors duration-150 hover:border-paper hover:bg-paper/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper lg:inline-flex"
          >
            {t("landing.nav.find")}
          </a>
          <LanguageToggle tone="light" />
          {/* At lg the wrapper is display: contents, so the control is a plain flex item (or nothing at all, as before). */}
          <div className="hidden lg:contents">
            <AccountControl pathname="/" />
          </div>
          <LandingMenu />
        </nav>
      </div>
    </header>
  );
}
