"use client";

// "Skip to main content": the first Tab stop on every page. It points at #main (the field workspace
// has one). Pages without a #main fall back to their first <main>, so the link never does nothing.
// Hidden until it has keyboard focus. White on the deep teal header, so it stands out from it.

import type { MouseEvent } from "react";

import { useT } from "@/lib/i18n/client";

export function SkipLink() {
  const t = useT();
  function skip(event: MouseEvent<HTMLAnchorElement>) {
    const target = document.getElementById("main") ?? document.querySelector<HTMLElement>("main");
    if (!target) return;
    event.preventDefault();
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus();
    target.scrollIntoView({ block: "start" });
  }

  return (
    <a
      href="#main"
      onClick={skip}
      className="sr-only no-underline focus-visible:not-sr-only focus-visible:fixed focus-visible:left-4 focus-visible:top-3 focus-visible:z-[110] focus-visible:rounded-control focus-visible:bg-paper focus-visible:px-4 focus-visible:py-2 focus-visible:text-[15px] focus-visible:font-medium focus-visible:text-teal-deep focus-visible:shadow-lift focus-visible:outline-teal"
    >
      {t("shared.skipLink")}
    </a>
  );
}
