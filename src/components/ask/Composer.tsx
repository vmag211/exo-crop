// The question box at the bottom of the conversation: a labelled field (500 characters at most),
// Enter sends, Shift+Enter starts a new line. Client only (imported by AskView).

import { useId } from "react";
import type { Ref } from "react";

import { SignalOffIcon } from "@/components/ask/AskIcons";
import { MAX_QUESTION } from "@/components/ask/conversation";
import { Button } from "@/components/shared/Button";
import { Icon } from "@/components/shared/Icon";

export function Composer({
  value,
  onChange,
  onSubmit,
  busy,
  online,
  inputRef,
}: {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  /** A live answer is on its way. */
  busy: boolean;
  online: boolean;
  inputRef: Ref<HTMLTextAreaElement>;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const nearLimit = value.length >= MAX_QUESTION - 50;
  const empty = value.trim().length === 0;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      className="rounded-card border border-line bg-paper p-4 shadow-lift"
    >
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="text-[16px] font-medium text-loam">
          Ask your own question
        </label>
        <span className={`figure text-[13px] ${nearLimit ? "text-clay" : "text-muted"}`}>
          {value.length} / {MAX_QUESTION}
          <span className="sr-only"> characters</span>
        </span>
      </div>
      <div className="mt-2 flex items-end gap-3">
        <textarea
          id={id}
          ref={inputRef}
          value={value}
          maxLength={MAX_QUESTION}
          rows={2}
          enterKeyHint="send"
          aria-describedby={hintId}
          placeholder="For example: how do dry spells affect my field?"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onSubmit();
            }
          }}
          className="max-h-40 min-h-[4.5rem] w-full resize-none rounded-control border border-line bg-paper px-4 py-3 text-[16px] leading-6 text-loam [field-sizing:content] placeholder:text-muted hover:border-sage"
        />
        <Button type="submit" aria-disabled={busy || empty || undefined} className="shrink-0">
          {busy ? "Answering" : "Ask"}
          <Icon name="arrowRight" />
        </Button>
      </div>
      <p id={hintId} className="mt-2.5 flex items-start gap-1.5 text-[14px] leading-snug text-muted">
        {online ? (
          "Enter sends, Shift and Enter start a new line. Typed questions get a live answer."
        ) : (
          <>
            <SignalOffIcon size={16} className="mt-px text-clay" />
            <span>You are offline. Typed questions need internet; the saved questions on the left still work.</span>
          </>
        )}
      </p>
    </form>
  );
}
