"use client";

// The field workspace could not be read: usually a public data service (NASA, USDA, Open-Meteo)
// that did not answer while a live field was being analysed. It renders inside the workspace, in
// place of the page, so the header, footer and rail stay. Calm words, three ways forward.
// Props: this Next version passes `error`, `retry` (re-fetch and re-render this segment) and `reset`
// (clear the error without re-fetching). `retry` is the right one here: the data is what failed.
// Source: node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Button, buttonClass } from "@/components/shared/Button";
import { Icon } from "@/components/shared/Icon";

/** The server-log reference for a server error; an error from a Client Component has none. */
function digestOf(error: unknown): string | null {
  if (typeof error === "object" && error !== null && "digest" in error) {
    const digest = (error as { digest?: unknown }).digest;
    if (typeof digest === "string" && digest.trim() !== "") return digest;
  }
  return null;
}

export default function FieldError({ error, retry }: { error: unknown; retry: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const digest = digestOf(error);

  return (
    <section
      role="alert"
      aria-labelledby="field-error-heading"
      className="rounded-card border border-line bg-paper px-9 py-10 shadow-card"
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-cream text-clay">
        <Icon name="alert" size={24} />
      </span>
      <p className="eyebrow mt-6">Data services</p>
      <h1 id="field-error-heading" className="mt-3 max-w-[22em] text-h2">
        We could not read the data for this spot
      </h1>
      <p className="mt-4 max-w-[34em] text-lede text-loam-2">
        One of the public data services did not answer. Your field is fine: try again in a moment.
      </p>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Button
          aria-disabled={pending || undefined}
          onClick={() => {
            if (pending) return;
            // Ask the server for fresh data, and re-render this segment with it.
            startTransition(() => {
              router.refresh();
              retry();
            });
          }}
        >
          <Icon name="reset" size={20} />
          {pending ? "Trying again" : "Try again"}
        </Button>
        <Link href="/" className={buttonClass("secondary")}>
          Pick another spot
        </Link>
        <Link href="/honduras" className={buttonClass("secondary")}>
          See the Honduras sample case
        </Link>
      </div>

      {digest ? (
        <p className="mt-8 border-t border-line pt-4 text-caption text-muted">
          Reference for the team: <span className="figure text-loam-2">{digest}</span>
        </p>
      ) : null}
    </section>
  );
}
