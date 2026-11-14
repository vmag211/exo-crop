// Slim site header: wordmark, and the two places you can always go.

import Link from "next/link";

import { Icon } from "@/components/shared/Icon";
import { Wordmark } from "@/components/shared/Wordmark";

export function Header({ changeField = true }: { changeField?: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-oat/90 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center justify-between px-8">
        <Link href="/" className="rounded-md no-underline" aria-label="Exo Crop: find your field">
          <Wordmark />
        </Link>
        <nav aria-label="Site" className="flex items-center gap-1 text-[15px] font-medium">
          {changeField ? (
            <Link href="/" className="inline-flex h-10 items-center gap-2 rounded-control px-3.5 text-loam no-underline hover:bg-sage-soft">
              <Icon name="pin" />
              Change field
            </Link>
          ) : null}
          <Link href="/data" className="inline-flex h-10 items-center gap-2 rounded-control px-3.5 text-loam no-underline hover:bg-sage-soft">
            <Icon name="globe" />
            Our data
          </Link>
        </nav>
      </div>
    </header>
  );
}
