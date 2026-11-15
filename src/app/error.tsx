"use client";

// App-wide error screen: calm, plain, with a way forward. Most likely cause is a data file the
// pipeline wrote in an unexpected shape, or a live data service that did not answer.
// This boundary replaces the page (and its header), so it draws its own header and footer.
// Props: this Next version passes `retry` (re-fetch and re-render the segment, stable since 16.3).
// Source: node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md

import Link from "next/link";

import { Button, buttonClass } from "@/components/shared/Button";
import { Footer } from "@/components/shared/Footer";
import { Header } from "@/components/shared/Header";
import { PlanetArt } from "@/components/shared/Wordmark";

function digestOf(error: unknown): string | null {
  if (error instanceof Error && "digest" in error && typeof error.digest === "string") return error.digest;
  return null;
}

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = digestOf(error);
  return (
    <>
      <Header />
      <main className="relative flex min-h-[640px] flex-1 items-center overflow-hidden">
        <PlanetArt className="pointer-events-none absolute right-8 top-1/2 size-[600px] -translate-y-1/2" />
        <div className="relative mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8 py-16 md:py-28">
          <div className="max-w-2xl">
            <p className="eyebrow">Something went wrong</p>
            <h1 className="mt-5 text-h1">We could not show this page.</h1>
            <p className="mt-5 max-w-xl text-lede text-loam-2">
              Something in the data for this page could not be read. Your field and your choices are not affected.
            </p>
            {digest ? <p className="figure mt-4 text-[13px] text-muted">Reference: {digest}</p> : null}
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <Button size="lg" onClick={() => retry()}>
                Try again
              </Button>
              {/* A plain link on purpose: a full reload clears whatever state caused the error. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/" className={buttonClass("secondary", "lg")}>
                Find your field
              </a>
              <Link href="/honduras" className={buttonClass("secondary", "lg")}>
                See the Honduras sample case
              </Link>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
