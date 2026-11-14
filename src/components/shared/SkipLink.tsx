"use client";

// "Skip to main content": the first Tab stop on every page. It points at #main (the field workspace
// has one). Pages without a #main fall back to their first <main>, so the link never does nothing.
// Hidden until it has keyboard focus.

import type { MouseEvent } from "react";

export function SkipLink() {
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
      className="sr-only no-underline focus-visible:not-sr-only focus-visible:fixed focus-visible:left-4 focus-visible:top-3 focus-visible:z-[110] focus-visible:rounded-control focus-visible:bg-field-green focus-visible:px-4 focus-visible:py-2 focus-visible:text-paper"
    >
      Skip to main content
    </a>
  );
}
