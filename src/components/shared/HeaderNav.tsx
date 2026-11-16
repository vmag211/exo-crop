"use client";

// The header's links, white on the deep teal header. A small client component so the link for the
// page you are on can say so (aria-current and a white pill), without any page passing a prop.
// Honduras carries a small "Sample" chip: it is the worked example of the whole product.
// The optional account control (Sign in, or the signed-in menu) sits after the language switch.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { AccountControl } from "@/components/auth/AccountControl";
import { LanguageToggle } from "@/components/i18n/LanguageToggle";
import { Chip } from "@/components/shared/Chip";
import { Icon } from "@/components/shared/Icon";
import { useT } from "@/lib/i18n/client";
import type { TFunction } from "@/lib/i18n/translate";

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
  const t = useT();
  const items = headerItems(changeField, t);
  return (
    <>
      <nav aria-label={t("shared.nav.site")} className="hidden items-center gap-1 text-[15px] font-medium tracking-[-0.01em] lg:flex">
        <Links items={items} pathname={pathname} />
      </nav>
      {/* Below 1024 px the links fold into a menu; the key resets it (closed) on every navigation. */}
      {/* The language switch stays in the bar at every width, beside the menu button on phones. */}
      {/* One wrapper holds the language switch and the account control, so the bar keeps three flex items at lg. */}
      <div className="ml-2 flex items-center gap-2">
        <LanguageToggle tone="light" />
        <AccountControl pathname={pathname} />
      </div>
      <MobileMenu key={pathname ?? ""} items={items} pathname={pathname} />
    </>
  );
}

function headerItems(changeField: boolean, t: TFunction): Item[] {
  return [
    ...(changeField ? [{ href: "/#find", label: t("shared.nav.changeField") }] : []),
    { href: "/data", label: t("shared.nav.data") },
    { href: "/honduras", label: t("shared.nav.honduras"), chip: t("shared.nav.sample") },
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
  const t = useT();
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
        aria-label={t("shared.nav.menu")}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex size-11 items-center justify-center rounded-control text-paper hover:bg-paper/10 focus-visible:outline-paper"
      >
        <Icon name={open ? "close" : "menu"} size={24} />
      </button>
      {open ? (
        <nav
          id="site-menu"
          aria-label={t("shared.nav.site")}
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
