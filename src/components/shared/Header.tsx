"use client";

// Site header: wordmark, and the places you can always go. The links live in HeaderNav so the
// one for the current page can be marked.
//
// `solid` (default): sticky, deep teal, white text. `overlay`: absolute and transparent with white
// text, to sit on top of a dark landing hero (the hero must be dark: the text is always white).

import Link from "next/link";
import { Suspense } from "react";

import { HeaderNav, HeaderNavList } from "@/components/shared/HeaderNav";
import { Wordmark } from "@/components/shared/Wordmark";
import { useT } from "@/lib/i18n/client";

export type HeaderVariant = "solid" | "overlay";

export function Header({
  changeField = true,
  variant = "solid",
}: {
  changeField?: boolean;
  variant?: HeaderVariant;
}) {
  const t = useT();
  const frame =
    variant === "overlay"
      ? "absolute inset-x-0 top-0 z-30 bg-transparent"
      : "sticky top-0 z-30 border-b border-paper/10 bg-teal-deep";
  return (
    <header className={`on-dark ${frame}`}>
      <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="rounded-md no-underline" aria-label={t("shared.homeLabel")}>
          <Wordmark tone="light" />
        </Link>
        {/* The path is URL data: read it inside Suspense, with the same links (none current) as the fallback. */}
        <Suspense fallback={<HeaderNavList changeField={changeField} pathname={null} />}>
          <HeaderNav changeField={changeField} />
        </Suspense>
      </div>
    </header>
  );
}
