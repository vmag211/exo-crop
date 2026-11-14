// Site footer: advice, not orders, said calmly on every page.

import Link from "next/link";

export function Footer({ children }: { children?: React.ReactNode }) {
  return (
    <footer className="mt-auto border-t border-line">
      <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-baseline justify-between gap-x-10 gap-y-2 px-8 py-6 text-[14px] text-muted">
        <div className="max-w-3xl space-y-1">
          {children}
          <p>
            Exo Crop suggests options from NASA and USDA data. Advice only: you and your extension agent make the
            call. Satellites see kilometres, not your fence line: check locally.
          </p>
        </div>
        <nav aria-label="More" className="flex items-center gap-5">
          <Link href="/data" className="text-muted hover:text-field-green">
            Our data
          </Link>
          <Link href="/honduras" className="text-muted hover:text-field-green">
            Where it goes next: Honduras
          </Link>
          <span className="text-loam-2">From orbit to the furrow.</span>
        </nav>
      </div>
    </footer>
  );
}
