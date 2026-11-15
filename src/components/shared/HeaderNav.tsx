"use client";

// The header's links, white on the deep teal header. A small client component so the link for the
// page you are on can say so (aria-current and a white pill), without any page passing a prop.
// Honduras carries a small "Sample" chip: it is the worked example of the whole product.

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Chip } from "@/components/shared/Chip";

type Item = { href: string; label: string; chip?: string };

const LINK =
  "inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-control px-3.5 no-underline transition-colors duration-150 focus-visible:outline-paper";

function isCurrent(pathname: string | null, href: string): boolean {
  if (pathname === null) return false;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Also used as the Suspense fallback (no current page until the URL is known). */
export function HeaderNavList({ changeField, pathname }: { changeField: boolean; pathname: string | null }) {
  const items: Item[] = [
    ...(changeField ? [{ href: "/#find", label: "Change field" }] : []),
    { href: "/data", label: "Our data" },
    { href: "/honduras", label: "Honduras sample case", chip: "Sample" },
  ];
  return (
    <nav aria-label="Site" className="flex items-center gap-1 text-[15px] font-medium tracking-[-0.01em]">
      {items.map((item) => {
        const current = isCurrent(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={`${LINK} ${current ? "bg-paper/10 text-paper" : "text-paper/75 hover:bg-paper/5 hover:text-paper"}`}
          >
            {item.label}
            {item.chip ? (
              <Chip tone="inverse" size="sm">
                {item.chip}
              </Chip>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

export function HeaderNav({ changeField }: { changeField: boolean }) {
  return <HeaderNavList changeField={changeField} pathname={usePathname()} />;
}
