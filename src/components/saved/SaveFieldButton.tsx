"use client";

// "Save field" toggle for the field rail, shown only to people who can sign in (optional account).
// States: nothing at all when sign-in is not set up (no Supabase env vars, not even a placeholder);
// otherwise a quiet same-size placeholder until the browser knows the session; a "Save this field"
// link to /signin when signed out; when signed in, a Save / Saved toggle (its name carries the visible
// label plus the field name for screen readers) with a link to My fields, a six-second Undo after
// removing that really restores the field (its name and its saved setup), and one polite, plain error
// line (with a "Sign in again" link when the session ended). It never blocks the page: nothing from
// "@/lib/saved" that touches the network is called while rendering, only from an effect (is it
// saved?) or a click.

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { SignInLink } from "@/components/saved/SignInLink";
import { Button } from "@/components/shared/Button";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/translate";
import {
  getFieldConfig,
  isFieldSaved,
  listSavedFields,
  removeField,
  saveField,
  saveFieldConfig,
  useSession,
  type FieldConfig,
  type Result,
  type SavedReason,
} from "@/lib/saved";

type Props = { fieldId: string; name: string; lat: number | null; lon: number | null; className?: string };
/** What is running now (undo shows the saving label). */
type Pending = "save" | "remove" | null;
/** What a click asks for. "undo" saves the field again together with the name and setup it had. */
type Action = "save" | "remove" | "undo";
type ErrorKind = "offline" | "invalid" | "signedOut" | "failed" | "removeFailed";

const ERROR_KEY = {
  offline: "saved.error.offline",
  invalid: "saved.error.invalid",
  signedOut: "saved.error.signedOut",
  failed: "saved.error.failed",
  removeFailed: "saved.error.removeFailed",
} as const satisfies Record<ErrorKind, MessageKey>;

/** One fixed height: the button (2.5rem), a gap and one caption line, so the rail does not jump between states. */
const WRAP = "min-h-[4.25rem]";
/** How long the Undo row stays after a field is removed. */
const UNDO_MS = 6000;
const FAILED: Result<never> = { ok: false, reason: "failed", message: "" };
const TEXT_LINK =
  "rounded-md font-medium text-teal underline decoration-sage underline-offset-4 transition-colors duration-150 hover:text-loam";

export function SaveFieldButton({ className = "", ...props }: Props) {
  const session = useSession();
  // Sign-in is not set up: show nothing at all, not even the wrapper or the placeholder.
  if (!session.configured) return null;
  if (!session.ready) {
    // Same size as the real control; no animation, so nothing to switch off for reduced motion.
    return (
      <div aria-hidden className={`${WRAP} ${className}`}>
        <div className="h-10 w-32 rounded-control bg-line/40" />
      </div>
    );
  }
  if (!session.user) return <SignedOutLink className={className} />;
  // Keyed by grower and field, so another field or another account starts fresh (and checks again).
  return <SignedInToggle key={`${session.user.id}:${props.fieldId}`} className={className} {...props} />;
}

/** Signed out: a quiet link to the sign-in page that brings the grower back to this exact view. */
function SignedOutLink({ className }: { className: string }) {
  const t = useT();
  const hintId = useId();

  return (
    <div className={`${WRAP} ${className}`}>
      <SignInLink describedBy={hintId} className={`inline-flex items-center text-small pointer-coarse:min-h-11 ${TEXT_LINK}`}>
        {t("saved.field.signedOutLink")}
      </SignInLink>
      <p id={hintId} className="text-caption text-muted">
        {t("saved.field.signedOutHint")}
      </p>
    </div>
  );
}

/** Which message a failed Result shows; null means "sign-in is not set up", which hides the control. */
function errorFor(reason: SavedReason, action: "save" | "remove"): ErrorKind | null {
  switch (reason) {
    case "unconfigured":
      return null;
    case "offline":
      return "offline";
    case "invalid":
      return "invalid";
    case "signed-out":
      return "signedOut";
    default:
      return action === "save" ? "failed" : "removeFailed";
  }
}

/** Signed in: the toggle. Mounted fresh for each grower and field (see the key above). */
function SignedInToggle({ fieldId, name, lat, lon, className = "" }: Props & { className?: string }) {
  const t = useT();
  /** null while the saved state is being read. */
  const [saved, setSaved] = useState<boolean | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [error, setError] = useState<ErrorKind | null>(null);
  const [undoOffered, setUndoOffered] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(false);
  /** What the field had when it was removed (its name and saved setup), so Undo can put it all back. */
  const kept = useRef<{ name: string | null; config: FieldConfig | null } | null>(null);

  // Is this field already in My fields? Failing to find out (offline, Supabase down) leaves the Save
  // button usable and says nothing until the grower clicks.
  useEffect(() => {
    let cancelled = false;
    isFieldSaved(fieldId)
      .then((result) => {
        if (cancelled) return;
        if (!result.ok && result.reason === "unconfigured") setUnavailable(true);
        else setSaved(result.ok ? result.data : false);
      })
      .catch(() => {
        if (!cancelled) setSaved(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fieldId]);

  // Never set state after unmount, and never leave the Undo timer running.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (undoTimer.current) clearTimeout(undoTimer.current);
    };
  }, []);

  function stopUndo() {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = null;
    setUndoOffered(false);
  }

  function offerUndo() {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndoOffered(true);
    undoTimer.current = setTimeout(() => {
      undoTimer.current = null;
      kept.current = null;
      if (mounted.current) setUndoOffered(false);
    }, UNDO_MS);
  }

  /** Shows an error line for a failed Result, or hides the control when sign-in is not set up. */
  function fail(reason: SavedReason, action: "save" | "remove") {
    const kind = errorFor(reason, action);
    if (kind === null) setUnavailable(true);
    else setError(kind);
  }

  /** Runs one save, remove or undo: shows the pending label, then the new state or one plain error line. */
  async function run(action: Action) {
    if (pending) return;
    // Take what Undo needs before stopUndo; the timer only clears it when the six seconds run out.
    const restore = action === "undo" ? kept.current : null;
    stopUndo();
    setError(null);
    setPending(action === "remove" ? "remove" : "save");
    let result: Result<unknown>;
    /** Undo saved the field again but could not put its setup back. */
    let setupFailure: SavedReason | null = null;
    try {
      if (action === "remove") {
        // Look up the name and setup first, so Undo can restore them. If that fails, keep the field:
        // removing it now would make Undo lose them.
        const [cfg, list] = await Promise.all([getFieldConfig(fieldId), listSavedFields()]);
        if (!cfg.ok) result = cfg;
        else if (!list.ok) result = list;
        else {
          kept.current = { name: list.data.find((f) => f.fieldId === fieldId)?.name ?? null, config: cfg.data };
          result = await removeField(fieldId);
          if (!result.ok) kept.current = null;
        }
      } else if (action === "save") {
        kept.current = null;
        // Already saved (in another tab, or the state here was stale)? Do not write: saving again
        // would overwrite the name the grower may have changed in My fields.
        // If the lookup itself fails, go on and try the save: the save reports its own error.
        const known = await isFieldSaved(fieldId).catch(() => FAILED);
        if (known.ok && known.data) {
          if (mounted.current) {
            setSaved(true);
            setPending(null);
          }
          return;
        }
        result = await saveField({ fieldId, name, lat, lon });
      } else {
        result = await saveField({ fieldId, name: restore?.name ?? name, lat, lon });
        if (result.ok) {
          const config = restore?.config;
          if (config && (config.compare !== null || config.plantCrop !== null)) {
            try {
              const second = await saveFieldConfig(fieldId, { compare: config.compare, plantCrop: config.plantCrop });
              if (!second.ok) setupFailure = second.reason;
            } catch {
              setupFailure = "failed";
            }
          }
          kept.current = null;
        }
      }
    } catch {
      // The saved functions return a Result and never throw; this keeps the button from sticking if one ever does.
      result = FAILED;
    }
    if (!mounted.current) return;
    setPending(null);
    if (result.ok) {
      setSaved(action !== "remove");
      if (action === "remove") offerUndo();
      // The field is saved either way; only its setup could not be put back.
      if (setupFailure !== null) fail(setupFailure, "save");
      return;
    }
    fail(result.reason, action === "remove" ? "remove" : "save");
  }

  if (unavailable) return null;

  const checking = saved === null;
  const isSaved = saved === true;
  const busy = checking || pending !== null;
  // While the saved state is read the label is neutral ("Checking…"), not "Save field", so it never
  // offers an action it may have to take back.
  const label = checking
    ? t("saved.field.checkingShort")
    : pending === "save"
      ? t("saved.field.saving")
      : pending === "remove"
        ? t("saved.field.removing")
        : isSaved
          ? t("saved.field.saved")
          : t("saved.field.save");
  const errorText = error === null ? null : t(ERROR_KEY[error]);

  return (
    <div className={`${WRAP} ${className}`}>
      <Button
        variant="secondary"
        size="sm"
        // While a save or remove is running the button is aria-disabled, not disabled, so keyboard focus stays on it.
        disabled={checking}
        aria-disabled={pending !== null || undefined}
        aria-busy={busy || undefined}
        className={isSaved ? "border-teal! bg-teal-soft! text-teal-deep!" : ""}
        onClick={() => void run(isSaved ? "remove" : "save")}
      >
        <StarIcon filled={isSaved} className={isSaved ? "text-teal" : ""} />
        {label}
        {/* The accessible name starts with the visible label and adds what it does and to which field. */}
        {checking || pending !== null ? null : (
          <span className="sr-only"> {isSaved ? t("saved.field.srRemove", { name }) : t("saved.field.srSave", { name })}</span>
        )}
      </Button>

      <div className="mt-1.5 min-h-[1.2rem]">
        {/* Always mounted so a screen reader hears the message when it appears. */}
        <div aria-live="polite" className="text-caption text-loam">
          {errorText ? (
            <p className="flex items-start gap-1.5">
              <AlertMark />
              <span>
                {errorText}
                {error === "signedOut" ? (
                  <>
                    {" "}
                    <SignInLink className={TEXT_LINK}>{t("saved.error.signInAgain")}</SignInLink>
                  </>
                ) : null}
              </span>
            </p>
          ) : undoOffered ? (
            <p className="text-loam-2">
              {t("saved.field.removed")}{" "}
              <button type="button" onClick={() => void run("undo")} className={TEXT_LINK}>
                {t("saved.field.undo")}
              </button>
            </p>
          ) : null}
        </div>
        {!errorText && !undoOffered && isSaved && !pending ? (
          <Link href="/account" className={`text-caption ${TEXT_LINK}`}>
            {t("saved.field.myFields")}
          </Link>
        ) : null}
      </div>
    </div>
  );
}

/** A 16 px star: an outline when the field is not saved, filled when it is. */
function StarIcon({ filled, className = "" }: { filled: boolean; className?: string }) {
  return (
    <svg
      aria-hidden
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      <path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.85L12 16.9l-5.25 2.75 1-5.85L3.5 9.7l5.9-.9L12 3.5Z" />
    </svg>
  );
}

/** A small alert mark for the error line. The text stays loam: clay on the cream rail is 4.3:1, under 4.5:1. */
function AlertMark() {
  return (
    <svg
      aria-hidden
      width={14}
      height={14}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      className="mt-[3px] shrink-0 text-clay"
    >
      <circle cx={12} cy={12} r={9} />
      <path d="M12 7.5v5M12 16.5h.01" />
    </svg>
  );
}
