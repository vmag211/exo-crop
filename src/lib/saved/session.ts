// The signed-in session and the magic-link sign-in. Client only (reached through "@/lib/saved").
// Nothing here runs during server render: the session store starts on the first browser subscribe,
// and every Supabase call is made from an event handler or an effect, never from render.

import {
  isAuthPKCECodeVerifierMissingError,
  isAuthRetryableFetchError,
  type Session,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";

import { toLocale } from "@/lib/i18n/locales";
import { fail, failFrom, getSupabase, isOffline, isSupabaseConfigured, ok, reasonFor } from "./client";
import type { Result, SessionState } from "./index";
import { safeNextPath } from "./paths";

// ---------------------------------------------------------------------------------------------
// Session store (useSyncExternalStore). The server snapshot is a constant object, so the first
// client render matches the server HTML; the real session arrives after hydration.
// ---------------------------------------------------------------------------------------------

const SERVER_SNAPSHOT: SessionState = { ready: false, user: null, configured: isSupabaseConfigured };

let snapshot: SessionState = SERVER_SNAPSHOT;
const listeners = new Set<() => void>();
let started = false;

/** Replace the snapshot only when something a component can see actually changed (a token refresh must not re-render). */
function publish(next: SessionState): void {
  const prev = snapshot;
  if (
    prev.ready === next.ready &&
    prev.configured === next.configured &&
    prev.user?.id === next.user?.id &&
    prev.user?.email === next.user?.email
  ) {
    return;
  }
  snapshot = next;
  listeners.forEach((listener) => listener());
}

function setUser(session: Session | null): void {
  // Only the id and the email. Never the user's free-form metadata: the grower can edit it, so it is not to be trusted.
  const id = session?.user?.id;
  const email = session?.user?.email;
  const user = typeof id === "string" && id !== "" ? { id, email: typeof email === "string" ? email : null } : null;
  publish({ ready: true, user, configured: true });
}

function start(): void {
  const client = getSupabase();
  if (!client) {
    publish({ ready: true, user: null, configured: false });
    return;
  }
  // Kept for the page lifetime. The callback must not await or call other Supabase methods
  // (auth-js warns that this can deadlock), so it only reads the session it is given.
  client.auth.onAuthStateChange((_event, session) => setUser(session));
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!started) {
    started = true;
    start();
  }
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = (): SessionState => snapshot;
const getServerSnapshot = (): SessionState => SERVER_SNAPSHOT;

/** React hook: the current session, updated on sign-in and sign-out. Safe during render (no network). */
export function useSession(): SessionState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

// ---------------------------------------------------------------------------------------------
// Magic link
// ---------------------------------------------------------------------------------------------

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BAD_EMAIL = "Enter an email address like name@example.com.";
const TOO_MANY = "Too many sign-in emails were sent. Wait a few minutes and try again.";
// Auth setup problems the grower cannot fix by trying again: the project does not (yet) send sign-in emails to anyone.
const SETUP_CODES = ["email_address_not_authorized", "email_provider_disabled", "signup_disabled", "otp_disabled"];

/** Email a magic link. `next` is a same-site path to return to after sign-in (validated; anything else is ignored). */
export async function sendMagicLink(email: string, next?: string | null): Promise<Result<null>> {
  const client = getSupabase();
  if (!client) return fail("unconfigured");
  if (isOffline()) return fail("offline");
  const address = typeof email === "string" ? email.trim() : "";
  if (address.length > 254 || !EMAIL.test(address)) return fail("invalid", BAD_EMAIL);
  try {
    const locale = toLocale(document.documentElement.lang);
    const safe = safeNextPath(next, "/account");
    const emailRedirectTo = `${window.location.origin}/${locale}/auth/callback?next=${encodeURIComponent(safe)}`;
    const { error } = await client.auth.signInWithOtp({
      email: address,
      options: { emailRedirectTo, shouldCreateUser: true },
    });
    if (error) {
      if (error.status === 429 || error.code === "over_email_send_rate_limit") return fail("failed", TOO_MANY);
      if (error.code === "email_address_invalid") return fail("invalid", BAD_EMAIL);
      if (SETUP_CODES.includes(error.code ?? "")) return fail("unconfigured");
      return failFrom(error);
    }
    return ok(null);
  } catch (error) {
    return failFrom(error);
  }
}

// ---------------------------------------------------------------------------------------------
// Finishing the sign-in on /[lang]/auth/callback
// ---------------------------------------------------------------------------------------------

const EXPIRED = "This sign-in link has expired or was already used. Ask for a new one.";
const WRONG_BROWSER = "Open the link in the same browser you asked for it from, or ask for a new link.";
const INCOMPLETE = "This sign-in link is not complete. Ask for a new one.";
const DID_NOT_FINISH = "The sign-in did not finish. Ask for a new link.";

type Completion = Result<{ next: string }>;

// A PKCE code can be exchanged only once, and React strict mode runs effects twice:
// repeated calls for the same code share one promise.
let completion: { key: string; promise: Promise<Completion> } | null = null;

async function hasSession(client: SupabaseClient): Promise<boolean> {
  try {
    const { data } = await client.auth.getSession();
    return typeof data.session?.user?.id === "string" && data.session.user.id !== "";
  } catch {
    return false;
  }
}

/** The outcome after the code exchange returned an error (other than a missing verifier). */
async function afterFailure(client: SupabaseClient, error: unknown, next: string): Promise<Completion> {
  // The link may have been opened twice (second tab, a reload): a session already exists, so this is fine.
  if (await hasSession(client)) return ok({ next });
  // The exchange never got a clear answer (connection dropped mid-request, or the server failed). auth-js removes
  // the stored verifier even then, so the same link cannot be tried again: ask for a new one.
  if (reasonFor(error) === "offline" || isAuthRetryableFetchError(error)) return fail("failed", DID_NOT_FINISH);
  return fail("invalid", EXPIRED);
}

async function finish(client: SupabaseClient, next: string, search: URLSearchParams, hash: URLSearchParams): Promise<Completion> {
  const pick = (name: string): string | null => search.get(name) ?? hash.get(name);

  // a) The link itself reported a problem (Supabase puts it in the query or the hash).
  const errorCode = pick("error_code");
  const errorName = pick("error");
  const errorDescription = pick("error_description");
  if (errorCode || errorName || errorDescription) {
    if (errorCode === "otp_expired" || /expired|invalid/i.test(errorDescription ?? "")) return fail("invalid", EXPIRED);
    return fail("failed", DID_NOT_FINISH);
  }

  // b) PKCE: the link carries a one-time code, exchanged with the verifier kept in this browser.
  const code = search.get("code");
  if (code) {
    // Offline before the exchange spends nothing (the verifier stays), so the same link can be tried again.
    if (isOffline()) return fail("offline");
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (!error) return ok({ next });
    if (isAuthPKCECodeVerifierMissingError(error)) {
      // After a first successful exchange the verifier is gone, so a second click lands here too.
      return (await hasSession(client)) ? ok({ next }) : fail("failed", WRONG_BROWSER);
    }
    return afterFailure(client, error, next);
  }

  // c) No code: fine only if the grower is already signed in.
  return (await hasSession(client)) ? ok({ next }) : fail("failed", INCOMPLETE);
}

/** Finish the magic-link sign-in on /[lang]/auth/callback. Returns the safe `next` path to go to. */
export function completeSignIn(): Promise<Completion> {
  const client = getSupabase();
  if (!client) return Promise.resolve(fail("unconfigured"));
  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const next = safeNextPath(search.get("next"), "/account");
  const key = search.get("code") ?? "none";
  const run = async (): Promise<Completion> => {
    try {
      return await finish(client, next, search, hash);
    } catch (error) {
      return failFrom(error);
    }
  };

  // Only a real code is memoised: without one there is nothing that can be spent twice,
  // and a later visit to the callback page must look at the session again.
  if (key === "none") return run();
  if (completion?.key === key) return completion.promise;
  const promise = run();
  completion = { key, promise };
  // Offline before the exchange spent nothing (the verifier is kept): let the next call try again.
  void promise.then((result) => {
    if (!result.ok && result.reason === "offline" && completion?.promise === promise) completion = null;
  });
  return promise;
}

export async function signOut(): Promise<Result<null>> {
  const client = getSupabase();
  if (!client) return fail("unconfigured");
  try {
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) return failFrom(error);
    return ok(null);
  } catch (error) {
    return failFrom(error);
  }
}
