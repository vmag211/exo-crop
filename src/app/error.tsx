"use client";

// App-wide error screen: calm, plain, with a way forward. Most likely cause is a data file the
// pipeline wrote in an unexpected shape.

import { Button } from "@/components/shared/Button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start justify-center gap-4 px-8 py-20">
      <h1 className="text-4xl">We could not show this page.</h1>
      <p className="text-loam-2">
        Something in the data for this page could not be read. Your field and your choices are not affected. Try again,
        or go back and open an example field.
      </p>
      {error.digest ? <p className="figure text-[13px] text-muted">Reference: {error.digest}</p> : null}
      <div className="flex gap-3">
        <Button onClick={reset}>Try again</Button>
        {/* A plain link on purpose: a full reload clears whatever state caused the error. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="inline-flex h-12 items-center rounded-control border border-line bg-paper px-5 font-medium text-loam no-underline hover:bg-teal-soft">
          Find your field
        </a>
      </div>
    </main>
  );
}
