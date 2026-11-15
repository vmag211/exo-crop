// One turn of the conversation: the grower's question as a teal-soft bubble on the right, then what
// came back on the left (a typing indicator, an answer card, or a clear error with the reason).
// Client only.

import type { Ref } from "react";

import { AnswerCard } from "@/components/ask/AnswerCard";
import { useOnline, type Turn } from "@/components/ask/conversation";
import { Button } from "@/components/shared/Button";
import { Icon } from "@/components/shared/Icon";
import { ErrorState } from "@/components/shared/States";

const FAILURE_TITLE = {
  unavailable: "Live answers are not available right now",
  failed: "We could not get an answer",
} as const;

/**
 * The wrapper reports "offline" for any request that never got a reply: no connection, but also a
 * timeout, a DNS failure or a stopped server. Only say "You are offline" when the browser agrees.
 */
function failureTitle(reason: "offline" | "unavailable" | "failed", online: boolean): string {
  if (reason !== "offline") return FAILURE_TITLE[reason];
  return online ? "Live answers did not come back" : "You are offline";
}

/** The route's own words for "I do not know this field id" (src/app/api/ask/route.ts, 404). */
const UNKNOWN_FIELD = /no field with id/i;

/**
 * What to tell the grower. A live field (a spot searched for, not one of the example fields) can be
 * unknown to the answer route; its "No field with id ..." is plain-worded here, and only then.
 */
function plainMessage(message: string, live: boolean): { text: string; replaced: boolean } {
  return live && UNKNOWN_FIELD.test(message)
    ? { text: "Live answers are not available for this spot yet.", replaced: true }
    : { text: message, replaced: false };
}

/** The reason a question failed, in plain words, and what the grower can do. */
function FailureText({ message, reason, live }: { message: string; reason: "offline" | "unavailable" | "failed"; live: boolean }) {
  const { text, replaced } = plainMessage(message, live);
  return (
    <>
      <p>{text}</p>
      {live && !replaced && reason !== "offline" ? (
        <p className="mt-1.5 text-caption text-muted">
          A spot you searched for has no saved answers, so each question needs the live answer service.
        </p>
      ) : null}
      <p className="mt-1.5 text-caption text-muted">Your question is kept, so you can try again.</p>
    </>
  );
}

function TypingIndicator() {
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
      <span className="text-small text-loam-2">Writing an answer from your field&rsquo;s data</span>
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
  const online = useOnline();
  return (
    <li ref={ref} className="scroll-mb-64 scroll-mt-36 lg:scroll-mt-24 space-y-3">
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-card rounded-br-md bg-teal-soft px-4 py-3 text-body text-loam">
          <span className="sr-only">You asked: </span>
          {turn.question}
        </p>
      </div>
      {turn.status === "pending" ? <TypingIndicator /> : null}
      {turn.status === "answered" ? <AnswerCard question={turn.question} answer={turn.answer} /> : null}
      {turn.status === "failed" ? (
        <ErrorState
          title={failureTitle(turn.reason, online)}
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
              Try again
            </Button>
          }
        >
          <FailureText message={turn.message} reason={turn.reason} live={live} />
        </ErrorState>
      ) : null}
    </li>
  );
}
