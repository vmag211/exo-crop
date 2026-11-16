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

/**
 * True when both env vars are set to something usable. A key starting with "sb_secret_" counts as
 * NOT configured: the secret key must never be used in the browser, so if one is pasted into a
 * NEXT_PUBLIC_ var by mistake we refuse to build a client with it (it would ship in the bundle).
 */
export const isSupabaseConfigured: boolean =
  hasUsableUrl(URL_VALUE) && typeof KEY_VALUE === "string" && KEY_VALUE !== "" && !KEY_VALUE.startsWith("sb_secret_");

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
    });
  }
  return cached;
}
