// Private helpers for src/lib/saved (client only, reached through "@/lib/saved"): the lazy browser
// client, Result builders, mapping of Supabase errors to SavedReason, and the signed-in check.

import { isAuthRetryableFetchError, type SupabaseClient } from "@supabase/supabase-js";

import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import type { Result, SavedReason } from "./index";

export { getSupabase, isSupabaseConfigured };

export const ok = <T,>(data: T): Result<T> => ({ ok: true, data });

const MESSAGES: Record<SavedReason, string> = {
  unconfigured: "Saving is not set up yet.",
  offline: "You seem to be offline. Check your connection and try again.",
  "signed-out": "Sign in to save your fields.",
  invalid: "That could not be saved. Check what you entered.",
  "not-found": "That was not found. It may have been removed.",
  failed: "Something went wrong. Try again in a moment.",
};

export function fail<T>(reason: SavedReason, message?: string): Result<T> {
  return { ok: false, reason, message: message ?? MESSAGES[reason] };
}

export function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

const NETWORK = /failed to fetch|networkerror|network request failed|load failed|fetch failed/i;

/** The SavedReason for an error from supabase-js (auth or PostgREST) or from fetch itself. */
export function reasonFor(error: unknown): SavedReason {
  if (isOffline() || isAuthRetryableFetchError(error)) return "offline";
  if (error instanceof TypeError && NETWORK.test(error.message)) return "offline";
  if (error && typeof error === "object") {
    const e = error as { code?: unknown; status?: unknown; message?: unknown };
    const code = typeof e.code === "string" ? e.code : "";
    if (typeof e.message === "string" && NETWORK.test(e.message)) return "offline";
    if (code === "PGRST116") return "not-found";
    if (code === "PGRST301" || code === "PGRST302" || code === "42501" || e.status === 401) return "signed-out";
    if (["23514", "22P02", "23502", "22001", "PGRST204"].includes(code)) return "invalid";
  }
  return "failed";
}

export function failFrom<T>(error: unknown): Result<T> {
  return fail(reasonFor(error));
}

export type Ready = { client: SupabaseClient; userId: string };

/** The client and the signed-in grower's id, or the reason there is none. Reads the stored session (no network unless a refresh is due). */
export async function requireUser(): Promise<Result<Ready>> {
  const client = getSupabase();
  if (!client) return fail("unconfigured");
  if (isOffline()) return fail("offline");
  try {
    const { data, error } = await client.auth.getSession();
    if (error) return failFrom(error);
    const userId = data.session?.user?.id;
    if (typeof userId !== "string" || userId === "") return fail("signed-out");
    return ok({ client, userId });
  } catch (error) {
    return failFrom(error);
  }
}
