"use client";

// The account control in the dark site headers (HeaderNav and LandingNav). Sign-in is optional, so
// it stays quiet: nothing at all when saving is not set up, a small "Sign in" link when signed out,
// and a round initial with a short menu (My fields, Account, Sign out) when signed in.
//
// The caller passes the current path: this component must not read the URL during render, because the
// landing header has no Suspense boundary around it. The query (view, scenario, crop) is read only in
// the Sign in click handler, so it still comes back after signing in, with no useSearchParams and no
// Suspense. The wrapper keeps the same size in every state (not checked yet, signed out, signed in) so
// the header never shifts when the session is known.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { useT } from "@/lib/i18n/client";
import { signOut, useSession } from "@/lib/saved";

const FRAME = "relative inline-flex h-10 min-w-[5.5rem] items-center justify-end";

const ITEM =
  "flex h-11 w-full items-center rounded-control px-3 text-left text-[15px] text-paper no-underline transition-colors duration-150 hover:bg-paper/10 focus-visible:outline-paper";

/** Back to the page you were on after signing in; never from the sign-in or auth pages themselves. */
function signinHref(pathname: string | null): string {
  if (pathname === null || pathname.startsWith("/signin") || pathname.startsWith("/auth/")) return "/signin";
  return `/signin?next=${encodeURIComponent(pathname)}`;
}

/** The first letter of the email, in capitals (a whole character, not half of a surrogate pair). */
function initialOf(source: string): string {
  const first = Array.from(source.trim())[0] ?? "";
  return Array.from(first.toUpperCase())[0] ?? "";
}

export function AccountControl({ pathname, className = "" }: { pathname: string | null; className?: string }) {
  const t = useT();
  const s = useSession();
  const router = useRouter();
  const frame = `${FRAME} ${className}`;
  // After a sign-out from the menu the trigger is gone: keyboard focus moves to the Sign in link that replaces it.
  const focusSignIn = useRef(false);
  const signInRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (s.ready && !s.user && focusSignIn.current) {
      focusSignIn.current = false;
      signInRef.current?.focus();
    }
  }, [s.ready, s.user]);

  if (!s.configured) return null;

  if (!s.ready) {
    return (
      <div className={frame}>
        <span aria-hidden="true" />
      </div>
    );
  }

  if (!s.user) {
    return (
      <div className={frame}>
        <Link
          ref={signInRef}
          href={signinHref(pathname)}
          onClick={(e) => {
            // A plain left click carries the query along (read here, in a handler, never during render).
            // Anything else (a new tab, a modified click) keeps the plain href.
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || pathname === null) return;
            e.preventDefault();
            router.push(signinHref(pathname + window.location.search));
          }}
          className="inline-flex h-10 items-center rounded-control px-3 text-[15px] font-medium text-paper/80 no-underline transition-colors duration-150 hover:bg-paper/5 hover:text-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
        >
          {t("auth.nav.signIn")}
        </Link>
      </div>
    );
  }

  return (
    <AccountMenu
      email={s.user.email}
      frame={frame}
      onSignedOut={() => {
        focusSignIn.current = true;
      }}
    />
  );
}

/** The signed-in disclosure: a round initial that opens a small panel of links and Sign out. */
function AccountMenu({ email, frame, onSignedOut }: { email: string | null; frame: string; onSignedOut: () => void }) {
  const t = useT();
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const signOutRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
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

  // After a failed sign-out the button was disabled (so it lost focus): put focus back on it.
  useEffect(() => {
    if (failed) signOutRef.current?.focus();
  }, [failed]);

  const toggle = () => {
    if (!open) setFailed(false);
    setOpen((v) => !v);
  };

  const onSignOut = async () => {
    setPending(true);
    setFailed(false);
    let ok = false;
    try {
      ok = (await signOut()).ok;
    } catch {
      ok = false;
    }
    setPending(false);
    if (ok) {
      onSignedOut();
      setOpen(false);
    } else setFailed(true);
  };

  const label = email ? t("auth.nav.menuLabel", { email }) : t("auth.nav.account");

  return (
    <div
      ref={wrapRef}
      className={frame}
      onBlur={(e) => {
        // Tabbing out of the menu closes it. A null target (window switch, a click on plain page) is left alone.
        const next = e.relatedTarget;
        if (open && next instanceof Node && !e.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={label}
        onClick={toggle}
        className="inline-flex size-10 items-center justify-center rounded-full border border-paper/40 bg-paper/10 text-[15px] font-semibold text-paper transition-colors duration-150 hover:bg-paper/20 focus-visible:outline-paper"
      >
        {initialOf(email ?? "") || initialOf(t("auth.nav.account"))}
      </button>
      {open ? (
        <div
          id={menuId}
          className="absolute right-0 top-full z-40 mt-2 w-64 rounded-card border border-paper/10 bg-teal-deep p-2 text-paper shadow-lift"
        >
          {email ? (
            <div className="min-w-0 border-b border-paper/10 px-3 pb-2 pt-1">
              <p className="text-[13px] text-on-dark-muted">{t("auth.nav.signedInAs")}</p>
              <p className="truncate text-[15px] font-medium text-paper" title={email}>
                {email}
              </p>
            </div>
          ) : null}
          <ul className={email ? "mt-2" : ""}>
            <li>
              <Link href="/account" onClick={() => setOpen(false)} className={ITEM}>
                {t("auth.nav.myFields")}
              </Link>
            </li>
            <li>
              <Link href="/account#account" onClick={() => setOpen(false)} className={ITEM}>
                {t("auth.nav.account")}
              </Link>
            </li>
            <li>
              <button
                ref={signOutRef}
                type="button"
                onClick={onSignOut}
                disabled={pending}
                aria-busy={pending}
                className={`${ITEM} disabled:cursor-wait`}
              >
                {pending ? t("auth.nav.signingOut") : t("auth.nav.signOut")}
              </button>
            </li>
          </ul>
          <p role="status" className={failed ? "px-3 pb-1 pt-2 text-[13px] font-medium text-wheat" : ""}>
            {failed ? t("auth.nav.signOutFailed") : null}
          </p>
        </div>
      ) : null}
    </div>
  );
}
