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
  if (isOffline()) return "offline";
  // auth-js wraps a fetch that got no answer (no network, or our own timeout) as status 0, and a 5xx
  // from the server as the same error class with that status: only the first one means offline.
  if (isAuthRetryableFetchError(error)) return (error as { status?: unknown }).status === 0 ? "offline" : "failed";
  if (error instanceof TypeError && NETWORK.test(error.message)) return "offline";
  if (error && typeof error === "object") {
    const e = error as { code?: unknown; status?: unknown; message?: unknown };
    const code = typeof e.code === "string" ? e.code : "";
    if (typeof e.message === "string" && NETWORK.test(e.message)) return "offline";
    if (code === "PGRST116") return "not-found";
    // The tables are not in the project (the migration has not been applied): the same as no sign-in set up.
    if (code === "PGRST205" || code === "42P01") return "unconfigured";
    // 42501 (row-level security or a missing privilege) is not a missing session: requireUser reports that.
    if (code === "PGRST301" || code === "PGRST302" || e.status === 401) return "signed-out";
    // 54000 is the per-grower row cap in the migration.
    if (["23514", "22P02", "23502", "22001", "PGRST204", "54000"].includes(code)) return "invalid";
  }
  return "failed";
}

const LIMIT_REACHED = "You have reached the limit of 200 saved items.";

export function failFrom<T>(error: unknown): Result<T> {
  const reason = reasonFor(error);
  const code = error && typeof error === "object" ? (error as { code?: unknown }).code : undefined;
  if (reason === "invalid" && code === "54000") return fail("invalid", LIMIT_REACHED);
  return fail(reason);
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
