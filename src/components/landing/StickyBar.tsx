"use client";

// The slim cream bar that slides down once the hero (#top) has scrolled out of view: the wordmark,
// the same section links as the hero's nav, and the "Find your field" button. While the hero is on
// screen the bar is off screen above the page, and it is also aria-hidden and inert, so a keyboard
// or a screen reader never lands on a control nobody can see. Below 640 px the button is a 44 px
// magnifier (its words stay as screen-reader text) so the mark, the button and the language switch
// fit one line at 360 px and up.

import Link from "next/link";
import { useEffect, useState } from "react";

import { LanguageToggle } from "@/components/i18n/LanguageToggle";
import { Icon } from "@/components/shared/Icon";
import { Wordmark } from "@/components/shared/Wordmark";
import { useT } from "@/lib/i18n/client";

const LINK =
  "rounded-sm text-[15px] font-medium text-loam-2 no-underline transition-colors duration-150 hover:text-teal";

/** The hero's bottom 40 px sit under the cream page that overlaps it: count the hero as gone from there. */
const HERO_OVERLAP_PX = 40;

export function StickyBar() {
  const t = useT();
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const hero = document.getElementById("top");
    if (!hero || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setShown(!entry.isIntersecting), {
      rootMargin: `-${HERO_OVERLAP_PX}px 0px 0px 0px`,
      threshold: 0,
    });
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      aria-hidden={!shown}
      inert={!shown}
      className={`fixed inset-x-0 top-0 z-50 h-16 border-b border-line bg-cream/90 backdrop-blur transition-transform duration-200 ease-out motion-reduce:transition-none ${
        shown ? "translate-y-0" : "-translate-y-full"
      }`}
    >
      <div className="mx-auto flex h-full w-full max-w-[1440px] items-center justify-between px-4 sm:px-6 md:px-10">
        <Link href="/" aria-label={t("landing.nav.homeLabel")} className="shrink-0 rounded-sm no-underline">
          <Wordmark />
        </Link>

        <nav aria-label={t("landing.nav.sectionsLabel")} className="flex items-center gap-2 sm:gap-4 lg:gap-9">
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
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center whitespace-nowrap rounded-control bg-teal text-[15px] font-medium text-paper no-underline transition-colors duration-150 hover:bg-loam sm:w-auto sm:px-4 lg:h-10"
          >
            <Icon name="search" size={20} className="sm:hidden" />
            <span className="sr-only sm:not-sr-only">{t("landing.nav.find")}</span>
          </a>
          <LanguageToggle tone="dark" />
        </nav>
      </div>
    </div>
  );
}
