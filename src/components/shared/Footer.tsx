"use client";

// Site footer on deep teal: who we are, the advice line (advice, not orders, said calmly on every
// page), and the places to go. Pages can add a note above the advice line through children.

import Link from "next/link";

import { Wordmark } from "@/components/shared/Wordmark";
import { useT } from "@/lib/i18n/client";

const LINK = "inline-flex min-h-11 items-center rounded-sm no-underline hover:underline md:min-h-0";

export function Footer({ children }: { children?: React.ReactNode }) {
  const t = useT();
  return (
    <footer className="on-dark mt-auto bg-teal-deep text-paper">
      <div className="mx-auto w-full max-w-[1600px] px-4 pb-8 pt-12 sm:px-6 lg:px-8 lg:pt-14">
        <div className="grid grid-cols-1 gap-x-16 gap-y-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)] md:gap-y-10">
          <div>
            <Link href="/" className="inline-block rounded-md no-underline" aria-label={t("shared.homeLabel")}>
              <Wordmark tone="light" />
            </Link>
            <p className="mt-4 text-body text-on-dark-muted">{t("shared.footer.tagline")}</p>
          </div>
          <div className="max-w-xl space-y-3 text-small text-on-dark-muted">
            {children}
            <p>
              {t("shared.footer.advice")}
            </p>
          </div>
          <nav aria-label={t("shared.footer.more")}>
            <p className="eyebrow">{t("shared.footer.explore")}</p>
            <ul className="mt-2 text-small font-medium md:mt-4 md:space-y-2.5">
              <li>
                <Link href="/" className={LINK}>
                  {t("shared.footer.findField")}
                </Link>
              </li>
              <li>
                <Link href="/data" className={LINK}>
                  {t("shared.nav.data")}
                </Link>
              </li>
              <li>
                <Link href="/honduras" className={LINK}>
                  {t("shared.nav.honduras")}
                </Link>
              </li>
            </ul>
          </nav>
        </div>
        <p className="mt-12 border-t border-paper/10 pt-5 text-caption text-on-dark-muted">
          {t("shared.footer.credits")}
        </p>
      </div>
    </footer>
  );
}
