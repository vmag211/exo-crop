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

// Named re-exports only (Next forbids star re-exports in a client boundary). Signatures are documented
// at each definition: session.ts (sign-in), paths.ts (redirect safety), fields.ts and configs.ts (saved items).
export { useSession, sendMagicLink, completeSignIn, signOut } from "./session";
export { safeNextPath } from "./paths";
export { listSavedFields, isFieldSaved, saveField, renameField, removeField, deleteAllMyData } from "./fields";
export { listFieldConfigs, getFieldConfig, saveFieldConfig } from "./configs";
