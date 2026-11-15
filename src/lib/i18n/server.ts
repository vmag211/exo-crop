// Server-side i18n: the language comes from the [lang] root segment (next/root-params), which
// src/proxy.ts fills in from the `lang` cookie. Works in any Server Component, generateMetadata and
// inside "use cache" functions (only `lang` joins the cache key). Not for Client Components (use
// useT from ./client) and not for route handlers (they read the cookie or the request body).

import { lang } from "next/root-params";

import { toLocale, type Locale } from "./locales";
import { makeT, type TFunction } from "./translate";

export async function getLocale(): Promise<Locale> {
  return toLocale(await lang());
}

/** `const t = await getT(); t("landing.nav.how")` */
export async function getT(): Promise<TFunction> {
  return makeT(await getLocale());
}
