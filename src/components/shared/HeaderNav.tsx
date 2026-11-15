"use client";

// The header's links, white on the deep teal header. A small client component so the link for the
// page you are on can say so (aria-current and a white pill), without any page passing a prop.
// Honduras carries a small "Sample" chip: it is the worked example of the whole product.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Chip } from "@/components/shared/Chip";
import { Icon } from "@/components/shared/Icon";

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
  const items = headerItems(changeField);
  return (
    <>
      <nav aria-label="Site" className="hidden items-center gap-1 text-[15px] font-medium tracking-[-0.01em] lg:flex">
        <Links items={items} pathname={pathname} />
      </nav>
      {/* Below 1024 px the links fold into a menu; the key resets it (closed) on every navigation. */}
      <MobileMenu key={pathname ?? ""} items={items} pathname={pathname} />
    </>
  );
}

function headerItems(changeField: boolean): Item[] {
  return [
    ...(changeField ? [{ href: "/#find", label: "Change field" }] : []),
    { href: "/data", label: "Our data" },
    { href: "/honduras", label: "Honduras sample case", chip: "Sample" },
  ];
}

function Links({ items, pathname, stacked = false }: { items: Item[]; pathname: string | null; stacked?: boolean }) {
  return (
    <>
      {items.map((item) => {
        const current = isCurrent(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={`${LINK} ${stacked ? "h-12 w-full" : ""} ${current ? "bg-paper/10 text-paper" : "text-paper/75 hover:bg-paper/5 hover:text-paper"}`}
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
    </>
  );
}

/** The phone and tablet menu: a 44 px button that drops the same links in a panel under the header. */
function MobileMenu({ items, pathname }: { items: Item[]; pathname: string | null }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="lg:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="site-menu"
        aria-label="Menu"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex size-11 items-center justify-center rounded-control text-paper hover:bg-paper/10 focus-visible:outline-paper"
      >
        <Icon name={open ? "close" : "menu"} size={24} />
      </button>
      {open ? (
        <nav
          id="site-menu"
          aria-label="Site"
          className="absolute inset-x-0 top-full flex flex-col gap-1 border-b border-paper/10 bg-teal-deep px-4 pb-4 pt-2 text-[16px] font-medium shadow-lift sm:px-6"
        >
          <Links items={items} pathname={pathname} stacked />
        </nav>
      ) : null}
    </div>
  );
}

export function HeaderNav({ changeField }: { changeField: boolean }) {
  return <HeaderNavList changeField={changeField} pathname={usePathname()} />;
}
