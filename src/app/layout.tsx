import type { Metadata } from "next";
import localFont from "next/font/local";

import { SkipLink } from "@/components/shared/SkipLink";

import "./globals.css";

// Geist and Geist Mono variable fonts (SIL Open Font License), bundled so the demo works offline.
// Source: https://github.com/google/fonts/tree/main/ofl (geist, geistmono)
const sans = localFont({
  src: "./fonts/Geist.ttf",
  variable: "--font-geist",
  weight: "100 900",
  display: "swap",
});
const mono = localFont({
  src: "./fonts/GeistMono.ttf",
  variable: "--font-geist-mono",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Exo Crop", template: "%s · Exo Crop" },
  description:
    "Choose a better rotation for your field. 25 years of NASA satellite data and USDA records, read for one field.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full bg-cream text-loam">
        <div className="desktop-app flex min-h-screen flex-col">
          <SkipLink />
          {children}
        </div>
        <div className="narrow-note min-h-screen flex-col items-center justify-center gap-3 px-8 text-center">
          <p className="font-display text-2xl font-semibold tracking-tight">Exo Crop</p>
          <p className="max-w-sm text-loam-2">
            Exo Crop is built for a laptop or desktop screen. Open it on a wider window to find your field.
          </p>
        </div>
      </body>
    </html>
  );
}
