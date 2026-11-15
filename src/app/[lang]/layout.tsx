import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";

import { SkipLink } from "@/components/shared/SkipLink";
import { I18nProvider } from "@/lib/i18n/client";
import { LOCALES } from "@/lib/i18n/locales";
import { getLocale, getT } from "@/lib/i18n/server";

import "../globals.css";

// Geist and Geist Mono variable fonts (SIL Open Font License), bundled so the demo works offline.
// Source: https://github.com/google/fonts/tree/main/ofl (geist, geistmono)
const sans = localFont({
  src: "../fonts/Geist.ttf",
  variable: "--font-geist",
  weight: "100 900",
  display: "swap",
});
const mono = localFont({
  src: "../fonts/GeistMono.ttf",
  variable: "--font-geist-mono",
  weight: "100 900",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: { default: "Exo Crop", template: "%s · Exo Crop" },
    description: t("common.meta.description"),
  };
}

/** Both languages are prerendered; src/proxy.ts picks one per request from the `lang` cookie. */
export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

// The browser bar takes the header's deep teal. Source: node_modules/next/dist/docs/01-app/03-api-reference/04-functions/generate-viewport.md
export const viewport: Viewport = {
  themeColor: "#0a2f33",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={`${sans.variable} ${mono.variable} h-full`}>
      <body className="min-h-full bg-cream text-loam antialiased">
        <div className="flex min-h-dvh flex-col">
          <I18nProvider locale={locale}>
            <SkipLink />
            {children}
          </I18nProvider>
        </div>
      </body>
    </html>
  );
}
