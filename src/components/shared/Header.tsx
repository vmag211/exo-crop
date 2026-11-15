// Slim site header: wordmark, and the places you can always go. The links live in HeaderNav so the
// one for the current page can be marked.

import Link from "next/link";
import { Suspense } from "react";

import { HeaderNav, HeaderNavList } from "@/components/shared/HeaderNav";
import { Wordmark } from "@/components/shared/Wordmark";

export function Header({ changeField = true }: { changeField?: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-cream/90 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center justify-between px-8">
        <Link href="/" className="rounded-md no-underline" aria-label="Exo Crop: find your field">
          <Wordmark />
        </Link>
        {/* The path is URL data: read it inside Suspense, with the same links (none current) as the fallback. */}
        <Suspense fallback={<HeaderNavList changeField={changeField} pathname={null} />}>
          <HeaderNav changeField={changeField} />
        </Suspense>
      </div>
    </header>
  );
}
