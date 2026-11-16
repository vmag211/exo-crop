"use client";

// The magic-link landing page: finishes the sign-in, then sends the grower back to where they were.
// Calm states for a link that expired, one opened in another browser, no internet, and a copy of the
// app that has no account service. Never shows the raw error text (it is untrusted and English only).

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { buttonClass } from "@/components/shared/Button";
import { Icon } from "@/components/shared/Icon";
import { LoadingState } from "@/components/shared/States";
import { useT } from "@/lib/i18n/client";
import { completeSignIn, safeNextPath, type Result, type SavedReason } from "@/lib/saved";

type Outcome = { result: Result<{ next: string }>; expiredInUrl: boolean };

// The one-time PKCE code can be exchanged only once, and React StrictMode runs effects twice in
// development. So the first run starts the sign-in and every later run (and remount) reuses it.
let pending: Promise<Outcome> | null = null;

/** True when Supabase sent the grower back with an "expired link" error, in the query or the #hash. */
function urlSaysExpired(): boolean {
  for (const raw of [window.location.search, window.location.hash]) {
    const text = raw.replace(/^[?#]/, "");
    if (text && new URLSearchParams(text).get("error_code") === "otp_expired") return true;
  }
  return false;
}

function start(): Promise<Outcome> {
  if (pending) return pending;
  // Read the URL now, before the sign-in step has a chance to tidy it.
  const expiredInUrl = urlSaysExpired();
  pending = completeSignIn()
    .catch((): Result<{ next: string }> => ({ ok: false, reason: "failed", message: "" }))
    .then((result) => ({ result, expiredInUrl }));
  return pending;
}

/** A path worth landing on: not the sign-in pages themselves (a loop) and no control characters. */
function landingPath(path: string | null | undefined): string | null {
  if (typeof path !== "string") return null;
  if (/[\u0000-\u001f\u007f]/.test(path)) return null;
  if (path.startsWith("/signin") || path.startsWith("/auth/")) return null;
  return path;
}

type Problem = "expired" | "failed" | "offline" | "unconfigured";

function problemFor(reason: SavedReason, expiredInUrl: boolean): Problem {
  if (reason === "offline") return "offline";
  if (reason === "unconfigured") return "unconfigured";
  if (reason === "invalid" || reason === "not-found" || expiredInUrl) return "expired";
  return "failed";
}

type State = { kind: "waiting" } | { kind: "done" } | { kind: "problem"; problem: Problem };

const WRAP = "flex flex-col items-center text-center";

function Badge({ tone, children }: { tone: "teal" | "clay"; children: React.ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className={
        tone === "teal"
          ? "mb-6 flex size-14 items-center justify-center rounded-full bg-teal-soft text-teal-deep"
          : "mb-6 flex size-14 items-center justify-center rounded-full border border-line bg-paper text-clay"
      }
    >
      {children}
    </span>
  );
}

/** The same "Signing you in" screen, used as the Suspense fallback so nothing flashes. */
export function CallbackFallback() {
  const t = useT();
  return (
    <div className={WRAP}>
      <Badge tone="teal">
        <Icon name="orbit" size={24} />
      </Badge>
      <h1 className="text-h2">{t("auth.callback.wait")}</h1>
      <LoadingState label={t("auth.callback.wait")} className="mt-6" />
    </div>
  );
}

export function CallbackView() {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const retryNext = safeNextPath(landingPath(params.get("next")), "/account");
  const [state, setState] = useState<State>({ kind: "waiting" });
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let cancelled = false;
    void start().then(({ result, expiredInUrl }) => {
      if (cancelled) return;
      if (result.ok) {
        setState({ kind: "done" });
        router.replace(safeNextPath(landingPath(result.data.next), "/account"));
      } else {
        setState({ kind: "problem", problem: problemFor(result.reason, expiredInUrl) });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [router]);

  // Move focus to the explanation when it appears, so a screen reader reads it right away.
  const problem = state.kind === "problem" ? state.problem : null;
  useEffect(() => {
    if (problem) headingRef.current?.focus();
  }, [problem]);

  if (problem) {
    return (
      <div className={WRAP}>
        <Badge tone="clay">
          <Icon name="alert" size={24} />
        </Badge>
        <h1 ref={headingRef} tabIndex={-1} className="text-h2 outline-none">
          {t(`auth.callback.${problem}.title`)}
        </h1>
        <p className="mt-4 max-w-md text-lede text-loam-2">{t(`auth.callback.${problem}.body`)}</p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          {problem === "unconfigured" ? null : (
            <Link href={`/signin?next=${encodeURIComponent(retryNext)}`} className={buttonClass("primary", "lg")}>
              {t("auth.callback.again")}
            </Link>
          )}
          <Link href="/" className={buttonClass("secondary", "lg")}>
            {t("auth.callback.home")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={WRAP}>
      <Badge tone="teal">
        <Icon name={state.kind === "done" ? "check" : "orbit"} size={24} />
      </Badge>
      <h1 className="text-h2">{t("auth.callback.wait")}</h1>
      {state.kind === "done" ? (
        <p role="status" className="mt-6 text-lede text-loam-2">
          {t("auth.callback.done")}
        </p>
      ) : (
        <LoadingState label={t("auth.callback.wait")} className="mt-6" />
      )}
    </div>
  );
}
