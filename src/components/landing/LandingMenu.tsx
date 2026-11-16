"use client";

// The hero nav's menu below 1024 px: a 44 px button that opens a panel under the bar with the same
// links as the desktop nav (How it works, Honduras case, Our data, Find your field) and, last, the
// optional account control. Same pattern as the shared MobileMenu in HeaderNav (button with
// aria-expanded and aria-controls, panel pinned under the header), plus Escape returns focus to the
// button. The language switch stays in the bar itself, so it is not part of this panel.
// Desktop (lg and up) never shows this: the root is lg:hidden and the links live in LandingNav.

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { AccountControl } from "@/components/auth/AccountControl";
import { Icon } from "@/components/shared/Icon";
import { useT } from "@/lib/i18n/client";

const ITEM =
  "inline-flex h-12 w-full items-center whitespace-nowrap rounded-control px-3.5 no-underline transition-colors duration-150 focus-visible:outline-paper";
const QUIET = `${ITEM} text-paper/75 hover:bg-paper/5 hover:text-paper`;

export function LandingMenu() {
  const t = useT();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // An open account menu closes itself on Escape first; the next Escape closes this panel.
      if (panelRef.current?.querySelector('[aria-expanded="true"]')) return;
      setOpen(false);
      buttonRef.current?.focus();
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

  const close = () => setOpen(false);

  return (
    <div
      ref={wrapRef}
      className="lg:hidden"
      onBlur={(e) => {
        // Tabbing out of the panel closes it. A null target (window switch, a click on plain page) is left alone.
        const next = e.relatedTarget;
        if (open && next instanceof Node && !e.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={t("shared.nav.menu")}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex size-11 items-center justify-center rounded-control text-paper transition-colors duration-150 hover:bg-paper/10 focus-visible:outline-paper"
      >
        <Icon name={open ? "close" : "menu"} size={24} />
      </button>
      {open ? (
        <div
          ref={panelRef}
          id={panelId}
          className="absolute inset-x-0 top-full flex flex-col gap-1 border-b border-paper/15 bg-teal-deep px-4 pb-4 pt-2 text-[16px] font-medium shadow-lift sm:px-6"
        >
          <a href="#how" onClick={close} className={QUIET}>
            {t("landing.nav.how")}
          </a>
          <a href="#honduras" onClick={close} className={QUIET}>
            {t("landing.nav.honduras")}
          </a>
          <Link href="/data" onClick={close} className={QUIET}>
            {t("landing.nav.data")}
          </Link>
          <a href="#find" onClick={close} className={`${ITEM} mt-1 justify-center bg-paper text-teal-deep hover:bg-teal-soft`}>
            {t("landing.nav.find")}
          </a>
          {/* Empty (so hidden, with its rule) when sign-in is not set up. Right-aligned: the signed-in menu opens leftward from here. */}
          <div className="mt-1 flex justify-end border-t border-paper/10 pt-2 empty:hidden">
            <AccountControl pathname="/" />
          </div>
        </div>
      ) : null}
    </div>
  );
}
