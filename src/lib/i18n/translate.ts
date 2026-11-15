// The translation function, pure (no React, no Next). Used by t() on the server (server.ts),
// useT() on the client (client.tsx) and by plain TS helpers that receive a locale.
//
//   translate("es", "landing.nav.how")                 -> "Cómo funciona"
//   translate("es", "story.days", { count: 3 })        -> "3 días"   (placeholders: {count})
//
// A key missing in Spanish falls back to English, and a missing key altogether returns the key
// itself (never throws), so a half-translated screen still renders.

import { intlTag, type Locale } from "./locales";
import { NAMESPACES, type MessageKey } from "./messages";

export type { MessageKey } from "./messages";
export type Vars = Record<string, string | number>;
export type TFunction = (key: MessageKey, vars?: Vars) => string;

const TABLES: Record<Locale, Map<string, string>> = { en: new Map(), es: new Map() };
for (const [ns, table] of Object.entries(NAMESPACES)) {
  for (const [key, value] of Object.entries(table.en as Record<string, string>)) TABLES.en.set(`${ns}.${key}`, value);
  for (const [key, value] of Object.entries(table.es as Record<string, string>)) TABLES.es.set(`${ns}.${key}`, value);
}

function fill(template: string, vars: Vars | undefined, locale: Locale): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = vars[name];
    if (value === undefined) return whole;
    return typeof value === "number" ? value.toLocaleString(intlTag(locale)) : value;
  });
}

export function translate(locale: Locale, key: MessageKey, vars?: Vars): string {
  const template = TABLES[locale].get(key) ?? TABLES.en.get(key) ?? key;
  return fill(template, vars, locale);
}

/** A t() bound to one locale. */
export function makeT(locale: Locale): TFunction {
  return (key, vars) => translate(locale, key, vars);
}

/** True when the key exists (for keys built from data, e.g. `shared.crop.${code}`). */
export function hasMessage(key: string): key is MessageKey {
  return TABLES.en.has(key);
}

/** Like translate, for a key built at run time; falls back to `fallback` when the key does not exist. */
export function translateDynamic(locale: Locale, key: string, fallback: string, vars?: Vars): string {
  return hasMessage(key) ? translate(locale, key, vars) : fallback;
}
