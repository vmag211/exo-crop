"use client";

// The header's links. A small client component so the link for the page you are on can say so
// (aria-current and the same selected style as the field rail), without any page passing a prop.

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Icon, type IconName } from "@/components/shared/Icon";

type Item = { href: string; label: string; icon: IconName };

const LINK = "inline-flex h-10 items-center gap-2 rounded-control px-3.5 no-underline transition-colors duration-150";

function isCurrent(pathname: string | null, href: string): boolean {
  if (pathname === null) return false;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Also used as the Suspense fallback (no current page until the URL is known). */
export function HeaderNavList({ changeField, pathname }: { changeField: boolean; pathname: string | null }) {
  const items: Item[] = [
    ...(changeField ? [{ href: "/", label: "Change field", icon: "pin" as const }] : []),
    { href: "/data", label: "Our data", icon: "globe" },
    { href: "/honduras", label: "Where it goes next", icon: "arrowRight" },
  ];
  return (
    <nav aria-label="Site" className="flex items-center gap-1 text-[15px] font-medium">
      {items.map((item) => {
        const current = isCurrent(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={`${LINK} ${current ? "bg-sage-soft text-field-green" : "text-loam hover:bg-sage-soft"}`}
          >
            <Icon name={item.icon} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function HeaderNav({ changeField }: { changeField: boolean }) {
  return <HeaderNavList changeField={changeField} pathname={usePathname()} />;
}
