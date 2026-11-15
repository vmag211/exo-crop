"use client";

// "EN | ES": the language switch at the top of every page. Choosing a language stores it in the
// `lang` cookie for a year and reloads the page, so the server renders it in that language (the
// proxy reads the cookie). `tone` matches the bar it sits on: light text on the dark teal header
// and landing hero, dark text on the cream sticky bar.

import { useT, useLocale } from "@/lib/i18n/client";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, type Locale } from "@/lib/i18n/locales";

function choose(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; samesite=lax`;
  document.documentElement.lang = locale;
  window.location.reload();
}

export function LanguageToggle({ tone = "light", className = "" }: { tone?: "light" | "dark"; className?: string }) {
  const t = useT();
  const current = useLocale();
  const frame = tone === "light" ? "border-paper/40 text-paper" : "border-line text-loam";
  const on = tone === "light" ? "bg-paper text-teal-deep" : "bg-teal text-paper";
  const off = tone === "light" ? "text-paper/80 hover:bg-paper/10 hover:text-paper" : "text-loam-2 hover:bg-teal-soft hover:text-loam";

  const option = (locale: Locale, short: string, label: string, switchLabel: string) => {
    const active = current === locale;
    return (
      <button
        type="button"
        lang={locale}
        aria-pressed={active}
        aria-label={active ? label : switchLabel}
        title={active ? label : switchLabel}
        onClick={() => {
          if (!active) choose(locale);
        }}
        className={`h-full rounded-[6px] px-2.5 text-[13px] font-semibold tracking-wide transition-colors duration-150 ${active ? on : off}`}
      >
        {short}
      </button>
    );
  };

  return (
    <div
      role="group"
      aria-label={t("common.toggle.label")}
      className={`inline-flex h-9 shrink-0 items-center gap-0.5 rounded-control border p-0.5 ${frame} ${className}`}
    >
      {option("en", "EN", t("common.toggle.english"), t("common.toggle.switchToEn"))}
      {option("es", "ES", t("common.toggle.spanish"), t("common.toggle.switchTo"))}
    </div>
  );
}
