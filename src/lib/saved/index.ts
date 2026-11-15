"use client";

// Saved fields and setups for signed-in growers (optional sign-in, Supabase Auth with an email magic
// link, session kept in the browser). CONTRACT FILE: the exported names and types below are fixed so
// the auth pages, the header and the in-app save controls can be built in parallel. Stream D1 replaces
// the stub bodies with the real Supabase implementation without changing any signature.
//
// Rules for every function:
// - Client only. Never imported by a server component. Never throws: returns a Result.
// - Never blocks a page: the UI calls these from event handlers or effects, never during render.
// - When Supabase is not configured (env vars missing), offline, or the grower is signed out,
//   functions return { ok: false, reason } with the matching reason.

import type { Choices } from "@/components/compare/compareState";

export type SavedReason = "unconfigured" | "offline" | "signed-out" | "invalid" | "not-found" | "failed";
export type Result<T> = { ok: true; data: T } | { ok: false; reason: SavedReason; message: string };

/** The signed-in grower, or null. `ready` is false until the browser has checked for a session. */
export type SessionState = {
  ready: boolean;
  user: { id: string; email: string | null } | null;
  /** False when NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are missing. */
  configured: boolean;
};

/** One row of public.saved_fields. field_id is a frozen slug or a live id (src/lib/fieldId.ts). */
export type SavedField = {
  id: string;
  fieldId: string;
  name: string | null;
  lat: number | null;
  lon: number | null;
  createdAt: string;
};

/** The Compare setup kept for one field: the sliders and limits (Choices) plus the climate scenario key. */
export type SavedCompare = Choices & { scenario: string | null };

/** One row of public.field_configs. */
export type FieldConfig = {
  fieldId: string;
  compare: SavedCompare | null;
  plantCrop: string | null;
  updatedAt: string;
};

const unavailable = <T,>(): Promise<Result<T>> =>
  Promise.resolve({ ok: false, reason: "unconfigured", message: "Saving is not set up yet." });

/** React hook: the current session, updated on sign-in and sign-out. Safe during render (no network). */
export function useSession(): SessionState {
  return { ready: true, user: null, configured: false };
}

/** Email a magic link. `next` is a same-site path to return to after sign-in (validated; anything else is ignored). */
export function sendMagicLink(email: string, next?: string | null): Promise<Result<null>> {
  void email;
  void next;
  return unavailable();
}

/** Finish the magic-link sign-in on /[lang]/auth/callback. Returns the safe `next` path to go to. */
export function completeSignIn(): Promise<Result<{ next: string }>> {
  return unavailable();
}

export function signOut(): Promise<Result<null>> {
  return unavailable();
}

/** A same-site path for redirects (starts with "/", not "//", no scheme); anything else becomes the fallback. */
export function safeNextPath(next: string | null | undefined, fallback = "/account"): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  return next;
}

export function listSavedFields(): Promise<Result<SavedField[]>> {
  return unavailable();
}

export function isFieldSaved(fieldId: string): Promise<Result<boolean>> {
  void fieldId;
  return unavailable();
}

export function saveField(input: { fieldId: string; name?: string | null; lat?: number | null; lon?: number | null }): Promise<Result<SavedField>> {
  void input;
  return unavailable();
}

export function renameField(fieldId: string, name: string): Promise<Result<SavedField>> {
  void fieldId;
  void name;
  return unavailable();
}

export function removeField(fieldId: string): Promise<Result<null>> {
  void fieldId;
  return unavailable();
}

export function listFieldConfigs(): Promise<Result<FieldConfig[]>> {
  return unavailable();
}

export function getFieldConfig(fieldId: string): Promise<Result<FieldConfig | null>> {
  void fieldId;
  return unavailable();
}

/** Upsert: only the keys given are changed (compare, plantCrop). */
export function saveFieldConfig(
  fieldId: string,
  patch: { compare?: SavedCompare | null; plantCrop?: string | null },
): Promise<Result<FieldConfig>> {
  void fieldId;
  void patch;
  return unavailable();
}

/** Deletes every saved field and setup of the signed-in grower (not the account itself). */
export function deleteAllMyData(): Promise<Result<null>> {
  return unavailable();
}
