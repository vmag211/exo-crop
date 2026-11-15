// Supported UI languages. Pure: safe on the server, the client and in the proxy.
// English is the default; Spanish is for growers in the Honduras Dry Corridor and Spanish-speaking
// growers in North Carolina. The chosen language lives in the `lang` cookie (set by LanguageToggle),
// and src/proxy.ts rewrites every page request to /en/... or /es/... (the [lang] root segment).

export const LOCALES = ["en", "es"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/** Cookie that remembers the chosen language for a year. */
export const LOCALE_COOKIE = "lang";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

export function toLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** BCP 47 tag for Intl formatting (numbers, dates). Latin-American Spanish. */
export function intlTag(locale: Locale): string {
  return locale === "es" ? "es-419" : "en-US";
}
