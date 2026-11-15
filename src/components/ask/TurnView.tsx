// One turn of the conversation: the grower's question as a teal-soft bubble on the right, then what
// came back on the left (a typing indicator, an answer card, or a clear error with the reason).
// Client only.

import type { Ref } from "react";

import { AnswerCard } from "@/components/ask/AnswerCard";
import { UNREADABLE_ANSWER, useOnline, type Turn } from "@/components/ask/conversation";
import { Button } from "@/components/shared/Button";
import { Icon } from "@/components/shared/Icon";
import { failureMessage } from "@/components/shared/routes";
import { ErrorState } from "@/components/shared/States";
import { useLocale, useT } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/locales";
import type { TFunction } from "@/lib/i18n/translate";

/**
 * The wrapper reports "offline" for any request that never got a reply: no connection, but also a
 * timeout, a DNS failure or a stopped server. Only say "You are offline" when the browser agrees.
 */
function failureTitle(reason: "offline" | "unavailable" | "failed", online: boolean, t: TFunction): string {
  if (reason !== "offline") return t(reason === "unavailable" ? "ask.failure.unavailable" : "ask.failure.failed");
  return online ? t("ask.failure.noReply") : t("ask.failure.offline");
}

/** The route's own words for "I do not know this field id" (src/app/api/ask/route.ts, 404). */
const UNKNOWN_FIELD = /no field with id/i;

/**
 * What to tell the grower. A live field (a spot searched for, not one of the example fields) can be
 * unknown to the answer route; its "No field with id ..." is plain-worded here, and only then.
 */
function plainMessage(message: string, live: boolean, t: TFunction, locale: Locale): { text: string; replaced: boolean } {
  if (live && UNKNOWN_FIELD.test(message)) return { text: t("ask.failure.unknownSpot"), replaced: true };
  if (message === UNREADABLE_ANSWER) return { text: t("ask.failure.unreadable"), replaced: false };
  return { text: failureMessage({ message }, locale), replaced: false };
}

/** The reason a question failed, in plain words, and what the grower can do. */
function FailureText({ message, reason, live }: { message: string; reason: "offline" | "unavailable" | "failed"; live: boolean }) {
  const t = useT();
  const locale = useLocale();
  const { text, replaced } = plainMessage(message, live, t, locale);
  return (
    <>
      <p>{text}</p>
      {live && !replaced && reason !== "offline" ? (
        <p className="mt-1.5 text-caption text-muted">
          {t("ask.failure.liveNote")}
        </p>
      ) : null}
      <p className="mt-1.5 text-caption text-muted">{t("ask.failure.kept")}</p>
    </>
  );
}

function TypingIndicator() {
  const t = useT();
  return (
    <div
      role="status"
      className="inline-flex items-center gap-3 rounded-card border border-line bg-paper px-4 py-3 shadow-card"
    >
      <span aria-hidden="true" className="flex items-center gap-1.5">
        <span className="size-2 animate-pulse rounded-full bg-teal" />
        <span className="size-2 animate-pulse rounded-full bg-teal [animation-delay:200ms]" />
        <span className="size-2 animate-pulse rounded-full bg-teal [animation-delay:400ms]" />
      </span>
      <span className="text-small text-loam-2">{t("ask.typing")}</span>
    </div>
  );
}

export function TurnView({
  turn,
  onRetry,
  busy = false,
  live = false,
  ref,
}: {
  turn: Turn;
  onRetry: (question: string) => void;
  /** Another answer is on its way, so Try again waits for it. */
  busy?: boolean;
  /** A live field (any point on Earth): it has no saved answers, so the failure says why that matters. */
  live?: boolean;
  ref?: Ref<HTMLLIElement>;
}) {
  const t = useT();
  const online = useOnline();
  return (
    <li ref={ref} className="scroll-mb-64 scroll-mt-36 lg:scroll-mt-24 space-y-3">
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-card rounded-br-md bg-teal-soft px-4 py-3 text-body text-loam">
          <span className="sr-only">{t("ask.youAsked")}</span>
          {turn.question}
        </p>
      </div>
      {turn.status === "pending" ? <TypingIndicator /> : null}
      {turn.status === "answered" ? <AnswerCard question={turn.question} answer={turn.answer} /> : null}
      {turn.status === "failed" ? (
        <ErrorState
          title={failureTitle(turn.reason, online, t)}
          action={
            <Button
              variant="secondary"
              size="sm"
              aria-disabled={busy || undefined}
              onClick={() => {
                if (!busy) onRetry(turn.question);
              }}
            >
              <Icon name="reset" size={16} />
              {t("ask.retry")}
            </Button>
          }
        >
          <FailureText message={turn.message} reason={turn.reason} live={live} />
        </ErrorState>
      ) : null}
    </li>
  );
}
