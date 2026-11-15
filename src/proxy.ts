// Language routing. Every page lives under the [lang] root segment (src/app/[lang]), but the URLs
// people see stay plain (/field/union-corn, /data): this proxy rewrites each page request to
// /en/... or /es/... from the `lang` cookie (set by the language toggle). A URL that already
// starts with /en or /es is served as it is. API routes, Next internals and files are skipped.
// Source: node_modules/next/dist/docs/01-app/02-guides/internationalization.md

import { NextResponse, type NextRequest } from "next/server";

import { DEFAULT_LOCALE, LOCALES, LOCALE_COOKIE, isLocale } from "@/lib/i18n/locales";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const first = pathname.split("/")[1];
  if ((LOCALES as readonly string[]).includes(first)) return NextResponse.next();

  const cookie = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(cookie) ? cookie : DEFAULT_LOCALE;
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Pages only: not /api, not Next internals, not files with an extension (images, the favicon, data tiles).
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
