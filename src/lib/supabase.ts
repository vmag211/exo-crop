import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Browser-safe client: the publishable key is meant to ship in the bundle.
// The Supabase secret key must never be imported here or anywhere client-side.
// The client is created lazily, in the browser only: nothing Supabase-related runs during server
// render or at import time, so a page never waits on it and missing env vars cannot crash a build.
// Reached only through src/lib/saved/client.ts (the saved-items layer).

// Literal property reads, so Next inlines the values into the browser bundle.
const URL_VALUE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY_VALUE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

function hasUsableUrl(value: string | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    if (url.protocol === "https:") return true;
    return url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
  } catch {
    return false;
  }
}

/** True when the key is a legacy JWT whose role is service_role (the all-access key). */
function isServiceRoleJwt(key: string): boolean {
  const part = key.split(".")[1];
  if (!part) return false;
  try {
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    return JSON.parse(atob(padded))?.role === "service_role";
  } catch {
    return false;
  }
}

/**
 * True when both env vars are set to something usable. A key starting with "sb_secret_", or a JWT
 * whose role is "service_role", counts as NOT configured: the app never builds a client with it.
 * That does NOT keep such a key out of the browser bundle (Next inlines every NEXT_PUBLIC_ value at
 * build time), so a secret or service_role key must never be put in a NEXT_PUBLIC_ variable at all.
 * If one was, rotate it in the Supabase dashboard.
 */
export const isSupabaseConfigured: boolean =
  hasUsableUrl(URL_VALUE) &&
  typeof KEY_VALUE === "string" &&
  KEY_VALUE !== "" &&
  !KEY_VALUE.startsWith("sb_secret_") &&
  !isServiceRoleJwt(KEY_VALUE);

/** fetch with a 15 second limit, so a hung connection ends in an error instead of a spinner. Browser only (getSupabase is). */
function timedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (typeof AbortSignal.timeout !== "function") return fetch(input, init);
  const timeout = AbortSignal.timeout(15000);
  const signal =
    init?.signal && typeof AbortSignal.any === "function"
      ? AbortSignal.any([init.signal, timeout])
      : (init?.signal ?? timeout);
  return fetch(input, { ...init, signal });
}

let cached: SupabaseClient | null = null;

/** The shared browser client, or null on the server (render) or when Supabase is not configured. */
export function getSupabase(): SupabaseClient | null {
  if (typeof window === "undefined" || !isSupabaseConfigured) return null;
  if (!cached) {
    cached = createClient(URL_VALUE as string, KEY_VALUE as string, {
      auth: {
        flowType: "pkce",
        persistSession: true,
        autoRefreshToken: true,
        // The callback page exchanges the code itself (completeSignIn), once, with a clear error.
        detectSessionInUrl: false,
      },
      global: { fetch: timedFetch },
    });
  }
  return cached;
}
