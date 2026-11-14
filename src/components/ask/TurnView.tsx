// One turn of the conversation: the grower's question as a bubble on the right, then what came
// back on the left (a typing indicator, an answer card, or a clear error). Client only.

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

function TypingIndicator() {
  return (
    <div
      role="status"
      className="inline-flex items-center gap-3 rounded-card border border-line bg-paper px-4 py-3 shadow-card"
    >
      <span aria-hidden="true" className="flex items-center gap-1.5">
        <span className="size-2 animate-pulse rounded-full bg-field-green" />
        <span className="size-2 animate-pulse rounded-full bg-field-green [animation-delay:200ms]" />
        <span className="size-2 animate-pulse rounded-full bg-field-green [animation-delay:400ms]" />
      </span>
      <span className="text-[15px] text-loam-2">Writing an answer from your field&rsquo;s data</span>
    </div>
  );
}

export function TurnView({
  turn,
  onRetry,
  busy = false,
  ref,
}: {
  turn: Turn;
  onRetry: (question: string) => void;
  /** Another answer is on its way, so Try again waits for it. */
  busy?: boolean;
  ref?: Ref<HTMLLIElement>;
}) {
  const online = useOnline();
  return (
    <li ref={ref} className="scroll-mb-64 scroll-mt-24 space-y-3">
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-card rounded-br-md border border-sage bg-sage-soft px-4 py-2.5 text-[16px] leading-relaxed text-loam">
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
          {turn.message}
        </ErrorState>
      ) : null}
    </li>
  );
}
