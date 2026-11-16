"use client";

// A link to /signin that brings the grower back to this exact view after signing in. Used by the rail
// Save control and the Compare "Save this setup" control, both for the signed-out link and for the
// "Sign in again" link shown when a session ended. No network, and nothing is read from window while
// rendering: the address bar (query string with sliders, scenario, crop) is read only in the click.

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";

type Props = { children: ReactNode; className?: string; describedBy?: string };

export function SignInLink({ children, className = "", describedBy }: Props) {
  const router = useRouter();
  const pathname = usePathname();

  function onClick(e: MouseEvent<HTMLAnchorElement>) {
    // Read the address bar only here, in the click, never while rendering: the query string (sliders,
    // scenario, crop) is part of "this view". Modified clicks (new tab) follow the anchor's href.
    const target = `/signin?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    e.currentTarget.href = target;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    // next/link navigates to its href prop (the path alone), so a plain click goes through the router.
    e.preventDefault();
    router.push(target);
  }

  return (
    <Link
      href={`/signin?next=${encodeURIComponent(pathname)}`}
      onClick={onClick}
      aria-describedby={describedBy}
      className={className}
    >
      {children}
    </Link>
  );
}
