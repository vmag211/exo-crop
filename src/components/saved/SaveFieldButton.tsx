"use client";

// "Save field" toggle for the field rail, shown only to people who can sign in (optional account).
// States: a quiet same-size placeholder until the browser knows the session; nothing at all when
// sign-in is not set up (no Supabase env vars); a "Save this field" link to /signin when signed out;
// when signed in, a pressed/unpressed Save toggle with a link to My fields, a six-second Undo after
// removing, and one polite, plain error line. It never blocks the page: nothing from "@/lib/saved"
// that touches the network is called while rendering, only from an effect (is it saved?) or a click.

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type MouseEvent } from "react";

import { Button } from "@/components/shared/Button";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/translate";
import { isFieldSaved, removeField, saveField, useSession, type Result, type SavedReason } from "@/lib/saved";

type Props = { fieldId: string; name: string; lat: number | null; lon: number | null; className?: string };
type Pending = "save" | "remove" | null;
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
const TEXT_LINK =
  "rounded-md font-medium text-teal underline decoration-sage underline-offset-4 transition-colors duration-150 hover:text-loam";

export function SaveFieldButton({ className = "", ...props }: Props) {
  const session = useSession();
  if (!session.ready) {
    // Same size as the real control; no animation, so nothing to switch off for reduced motion.
    return (
      <div aria-hidden className={`${WRAP} ${className}`}>
        <div className="h-10 w-32 rounded-control bg-line/40" />
      </div>
    );
  }
  // Sign-in is not set up: show nothing at all, not even the wrapper.
  if (!session.configured) return null;
  if (!session.user) return <SignedOutLink className={className} />;
  // Keyed by grower and field, so another field or another account starts fresh (and checks again).
  return <SignedInToggle key={`${session.user.id}:${props.fieldId}`} className={className} {...props} />;
}

/** Signed out: a quiet link to the sign-in page that brings the grower back to this exact view. */
function SignedOutLink({ className }: { className: string }) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const hintId = useId();

  function onClick(e: MouseEvent<HTMLAnchorElement>) {
    // Read the address bar only here, in the click, never while rendering: the query string (sliders,
    // scenario, crop) is part of "this view". Modified clicks (new tab) follow the anchor's href.
    const target = `/signin?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    e.currentTarget.href = target;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    // next/link navigates to its href prop (the path alone), so a plain click goes through the router.
    e.preventDefault();
    router.push(target);
  }

  return (
    <div className={`${WRAP} ${className}`}>
      <Link
        href={`/signin?next=${encodeURIComponent(pathname)}`}
        onClick={onClick}
        aria-describedby={hintId}
        className={`inline-flex items-center text-small pointer-coarse:min-h-11 ${TEXT_LINK}`}
      >
        {t("saved.field.signedOutLink")}
      </Link>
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
      if (mounted.current) setUndoOffered(false);
    }, UNDO_MS);
  }

  /** Runs one save or remove: shows the pending label, then the new state or one plain error line. */
  async function run(action: "save" | "remove") {
    if (pending) return;
    stopUndo();
    setError(null);
    setPending(action);
    let result: Result<unknown>;
    try {
      result =
        action === "save"
          ? await saveField({ fieldId, name, lat, lon })
          : await removeField(fieldId);
    } catch {
      // The saved functions return a Result and never throw; this keeps the button from sticking if one ever does.
      result = { ok: false, reason: "failed", message: "" };
    }
    if (!mounted.current) return;
    setPending(null);
    if (result.ok) {
      setSaved(action === "save");
      if (action === "remove") offerUndo();
      return;
    }
    const kind = errorFor(result.reason, action);
    if (kind === null) setUnavailable(true);
    else setError(kind);
  }

  if (unavailable) return null;

  const checking = saved === null;
  const isSaved = saved === true;
  const busy = checking || pending !== null;
  const label = pending === "save" ? t("saved.field.saving") : pending === "remove" ? t("saved.field.removing") : isSaved ? t("saved.field.saved") : t("saved.field.save");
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
        aria-pressed={checking ? undefined : isSaved}
        aria-label={busy ? undefined : isSaved ? t("saved.field.ariaRemove", { name }) : t("saved.field.ariaSave", { name })}
        className={isSaved ? "border-teal! bg-teal-soft! text-teal-deep!" : ""}
        onClick={() => void run(isSaved ? "remove" : "save")}
      >
        <StarIcon filled={isSaved} className={isSaved ? "text-teal" : ""} />
        {label}
        {checking ? <span className="sr-only">{t("saved.field.checking")}</span> : null}
      </Button>

      <div className="mt-1.5 min-h-[1.2rem]">
        {/* Always mounted so a screen reader hears the message when it appears. */}
        <div aria-live="polite" className="text-caption text-loam">
          {errorText ? (
            <p className="flex items-start gap-1.5">
              <AlertMark />
              <span>{errorText}</span>
            </p>
          ) : undoOffered ? (
            <p className="text-loam-2">
              {t("saved.field.removed")}{" "}
              <button type="button" onClick={() => void run("save")} className={TEXT_LINK}>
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
