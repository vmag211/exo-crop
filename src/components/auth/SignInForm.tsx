"use client";

// The sign-in card on /signin: an email field that sends a magic link, then a "Check your email" state
// with a 60 s resend countdown. Sign-in is optional. Nothing here blocks the page: the Supabase calls
// live in @/lib/saved and run only from the submit and resend handlers, never during render. When the
// account service is not configured, or the browser is offline, the form stays visible but disabled and
// says why. Visible text goes through t("auth...."); the developer `message` of a failed Result is
// English-only and never shown.

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type RefObject } from "react";

import { landingPath } from "@/components/auth/paths";
import { Button, buttonClass } from "@/components/shared/Button";
import { Card } from "@/components/shared/Card";
import { Icon } from "@/components/shared/Icon";
import { EmptyState } from "@/components/shared/States";
import { useT } from "@/lib/i18n/client";
import { safeNextPath, sendMagicLink, useSession } from "@/lib/saved";

const RESEND_MS = 60_000;
const MAX_EMAIL_LENGTH = 254;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Stands in for the address while the sentence is translated, so the address can be set in bold. */
const EMAIL_MARK = "\u0001";

const FIELD_CLASS =
  "h-12 w-full rounded-control border border-field-edge bg-paper px-4 text-base text-loam placeholder:text-muted " +
  "transition-[border-color] duration-150 not-disabled:hover:border-loam-2 focus-visible:border-teal " +
  "focus-visible:outline-2 focus-visible:outline-teal aria-[invalid=true]:border-clay " +
  "disabled:cursor-not-allowed disabled:bg-cream disabled:text-muted";
const QUIET_LINK_CLASS =
  "inline-flex min-h-11 items-center rounded-sm text-base text-loam-2 underline underline-offset-4 hover:text-teal";

type Outcome = "sent" | "email" | "offline" | "unconfigured" | "failed";
type FormError = "email" | "offline" | "failed";

const ERROR_KEY = {
  email: "auth.signin.error.email",
  offline: "auth.signin.error.offline",
  failed: "auth.signin.error.failed",
} as const;

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** True while the browser reports a connection. The server and the first client render assume online. */
function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

/** Where to go after signing in: a same-site path, never back to the sign-in or callback pages. */
function destinationAfterSignIn(next: string | null): string {
  return safeNextPath(landingPath(next), "/account");
}

/** Asks for a link and turns every result, including a throw, into one outcome. */
async function deliver(address: string, next: string): Promise<Outcome> {
  try {
    const result = await sendMagicLink(address, next);
    if (result.ok) return "sent";
    switch (result.reason) {
      case "invalid":
        return "email";
      case "offline":
        return "offline";
      case "unconfigured":
        return "unconfigured";
      default:
        return "failed";
    }
  } catch {
    return "failed";
  }
}

function FormFields({
  email,
  onEmail,
  disabled,
  pending,
  error,
  inputRef,
}: {
  email: string;
  onEmail: (value: string) => void;
  disabled: boolean;
  pending: boolean;
  error: FormError | null;
  inputRef?: RefObject<HTMLInputElement | null>;
}) {
  const t = useT();
  const id = useId();
  const inputId = `${id}-email`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <>
      <label htmlFor={inputId} className="block text-base font-medium text-loam">
        {t("auth.signin.emailLabel")}
      </label>
      <input
        ref={inputRef}
        id={inputId}
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        value={email}
        onChange={(event) => onEmail(event.target.value)}
        disabled={disabled}
        aria-invalid={error === "email" ? true : undefined}
        aria-describedby={error ? `${hintId} ${errorId}` : hintId}
        className={`mt-1.5 ${FIELD_CLASS}`}
      />
      <p id={hintId} className="mt-1.5 text-small text-muted">
        {t("auth.signin.emailHint")}
      </p>
      {error ? (
        // A wrong address moves focus to the field, which reads this note through aria-describedby.
        // The other errors arrive after a wait, so they announce themselves.
        <p
          id={errorId}
          role={error === "email" ? undefined : "alert"}
          className="mt-2 flex items-start gap-2 text-base text-clay"
        >
          <Icon name="alert" size={16} className="mt-1" />
          <span>{t(ERROR_KEY[error])}</span>
        </p>
      ) : null}
      <Button
        type="submit"
        size="lg"
        disabled={disabled}
        aria-busy={pending}
        aria-disabled={pending || undefined}
        className="mt-6 w-full"
      >
        {pending ? t("auth.signin.sending") : t("auth.signin.submit")}
      </Button>
      <div className="mt-3 text-center">
        <Link href="/" className={QUIET_LINK_CLASS}>
          {t("auth.signin.withoutAccount")}
        </Link>
      </div>
    </>
  );
}

/** Same card, same size, controls off: shown while the page waits for the search params. */
export function SignInFormFallback() {
  return (
    <Card padded={false} className="p-5 sm:p-8">
      <form noValidate onSubmit={(event) => event.preventDefault()}>
        <FormFields email="" onEmail={() => {}} disabled pending={false} error={null} />
      </form>
    </Card>
  );
}

export function SignInForm() {
  const t = useT();
  const session = useSession();
  const online = useOnline();
  const next = destinationAfterSignIn(useSearchParams().get("next"));

  const [email, setEmail] = useState("");
  const [phase, setPhase] = useState<"form" | "sent">("form");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<FormError | null>(null);
  // Set when sendMagicLink itself reports that no account service is connected.
  const [unconfigured, setUnconfigured] = useState(false);
  const [resent, setResent] = useState(false);
  // The countdown. Both numbers come from Date.now() in a handler or the interval, never during render.
  const [resendAt, setResendAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  // Bumped to move focus into the email field once it has re-rendered with its error.
  const [focusTick, setFocusTick] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const configured = session.configured && !unconfigured;
  const disabled = !configured || !online;
  const seconds = resendAt === null ? 0 : Math.max(0, Math.ceil((resendAt - now) / 1000));

  // "Check your email" takes focus when it appears, so a screen reader hears it.
  useEffect(() => {
    if (phase === "sent") headingRef.current?.focus();
  }, [phase]);

  useEffect(() => {
    if (focusTick > 0) inputRef.current?.focus();
  }, [focusTick]);

  useEffect(() => {
    if (resendAt === null) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= resendAt) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendAt]);

  if (session.ready && session.user) {
    const who = session.user.email;
    return (
      <Card padded={false} className="p-5 sm:p-8">
        <h2 className="text-h3">{t("auth.signin.signedIn.title")}</h2>
        {who ? <p className="mt-3 break-words text-base text-loam-2">{t("auth.signin.signedIn.body", { email: who })}</p> : null}
        <Link href={next} className={buttonClass("primary", "lg", "mt-6 w-full")}>
          {next === "/account" ? t("auth.signin.signedIn.continue") : t("auth.signin.signedIn.continueNext")}
        </Link>
      </Card>
    );
  }

  function startCountdown() {
    const stamp = Date.now();
    setNow(stamp);
    setResendAt(stamp + RESEND_MS);
  }

  function showFailure(outcome: Exclude<Outcome, "sent">) {
    if (outcome === "unconfigured") {
      setUnconfigured(true);
      setError(null);
      setPhase("form");
    } else if (outcome === "email") {
      setError("email");
      setPhase("form");
      setFocusTick((n) => n + 1);
    } else {
      setError(outcome);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || disabled) return;
    const address = email.trim();
    setEmail(address);
    if (address.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(address)) {
      showFailure("email");
      return;
    }
    setError(null);
    setPending(true);
    const outcome = await deliver(address, next);
    setPending(false);
    if (outcome === "sent") {
      setResent(false);
      startCountdown();
      setPhase("sent");
    } else {
      showFailure(outcome);
    }
  }

  async function onResend() {
    if (pending || disabled || seconds > 0) return;
    setError(null);
    setResent(false);
    setPending(true);
    const outcome = await deliver(email, next);
    setPending(false);
    if (outcome === "sent") {
      setResent(true);
      startCountdown();
    } else {
      showFailure(outcome);
    }
  }

  function onOtherEmail() {
    setError(null);
    setResent(false);
    setResendAt(null);
    setPhase("form");
    setFocusTick((n) => n + 1);
  }

  const [beforeEmail, afterEmail = ""] = t("auth.signin.sent.body", { email: EMAIL_MARK }).split(EMAIL_MARK);
  // The line on screen counts every second. Screen readers hear it every 10 s, so they are not talked over.
  const spokenSeconds = Math.ceil(seconds / 10) * 10;

  return (
    <Card padded={false} className="p-5 sm:p-8">
      {!configured ? (
        <EmptyState title={t("auth.signin.unconfigured.title")} className="mb-6">
          {t("auth.signin.unconfigured.body")}
        </EmptyState>
      ) : null}
      <div role="status">
        {configured && !online ? (
          <EmptyState title={t("auth.signin.offline.title")} className="mb-6">
            {t("auth.signin.offline.body")}
          </EmptyState>
        ) : null}
      </div>

      {phase === "sent" ? (
        <div>
          <h2 ref={headingRef} tabIndex={-1} className="text-h3 outline-offset-4">
            {t("auth.signin.sent.title")}
          </h2>
          <p className="mt-3 break-words text-base text-loam-2">
            {beforeEmail}
            <span className="font-medium text-loam">{email}</span>
            {afterEmail}
          </p>
          <p className="mt-2 text-base text-loam-2">{t("auth.signin.sent.spam")}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button
              variant="secondary"
              disabled={disabled || pending || seconds > 0}
              aria-busy={pending}
              onClick={onResend}
            >
              {t("auth.signin.sent.resend")}
            </Button>
            {seconds > 0 ? (
              <span aria-hidden="true" className="text-small text-muted">
                {t("auth.signin.sent.resendIn", { seconds })}
              </span>
            ) : null}
          </div>
          <p aria-live="polite" className="sr-only">
            {seconds > 0 ? t("auth.signin.sent.resendIn", { seconds: spokenSeconds }) : ""}
          </p>
          <p role="status" className="mt-3 text-base text-loam-2 empty:hidden">
            {resent ? t("auth.signin.sent.resent") : ""}
          </p>
          {error && error !== "email" ? (
            <p role="alert" className="mt-3 flex items-start gap-2 text-base text-clay">
              <Icon name="alert" size={16} className="mt-1" />
              <span>{t(ERROR_KEY[error])}</span>
            </p>
          ) : null}
          <button
            type="button"
            onClick={onOtherEmail}
            className="mt-6 inline-flex min-h-11 items-center rounded-sm text-base text-teal underline underline-offset-4 hover:text-teal-deep"
          >
            {t("auth.signin.sent.otherEmail")}
          </button>
        </div>
      ) : (
        <form noValidate onSubmit={onSubmit}>
          <FormFields
            email={email}
            onEmail={setEmail}
            disabled={disabled}
            pending={pending}
            error={error}
            inputRef={inputRef}
          />
        </form>
      )}
    </Card>
  );
}
