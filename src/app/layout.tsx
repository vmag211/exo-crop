import type { Metadata, Viewport } from "next";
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

// The browser bar takes the header's deep teal. Source: node_modules/next/dist/docs/01-app/03-api-reference/04-functions/generate-viewport.md
export const viewport: Viewport = {
  themeColor: "#0a2f33",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} h-full`}>
      <body className="min-h-full bg-cream text-loam antialiased">
        <div className="flex min-h-dvh flex-col">
          <SkipLink />
          {children}
        </div>
      </body>
    </html>
  );
}
