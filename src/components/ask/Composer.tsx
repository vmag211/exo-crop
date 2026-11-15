// The question box at the bottom of the conversation: a labelled field (500 characters at most),
// Enter sends, Shift+Enter starts a new line. Client only (imported by AskView).

import { useId } from "react";
import type { Ref } from "react";

import { SignalOffIcon } from "@/components/ask/AskIcons";
import { MAX_QUESTION } from "@/components/ask/conversation";
import { Button } from "@/components/shared/Button";
import { Icon } from "@/components/shared/Icon";
import { useT } from "@/lib/i18n/client";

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
  const t = useT();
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
      className="rounded-card border border-line bg-paper p-4 shadow-lift focus-within:border-sage"
    >
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="text-small font-medium tracking-[-0.005em] text-loam">
          {t("ask.composer.label")}
        </label>
        <span className={`figure text-caption ${nearLimit ? "text-clay" : "text-muted"}`}>
          {value.length} / {MAX_QUESTION}
          <span className="sr-only">{t("ask.composer.characters")}</span>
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
          placeholder={t("ask.composer.placeholder")}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onSubmit();
            }
          }}
          className="max-h-40 min-h-[4.5rem] w-full resize-none rounded-control border border-muted/70 bg-cream/60 px-4 py-3 text-body leading-6 text-loam [field-sizing:content] placeholder:text-muted hover:border-loam-2 focus-visible:bg-paper"
        />
        <Button type="submit" aria-disabled={busy || empty || undefined} className="shrink-0">
          {busy ? t("ask.composer.answering") : t("ask.composer.ask")}
          <Icon name="arrowRight" />
        </Button>
      </div>
      <p id={hintId} className="mt-2.5 flex items-start gap-1.5 text-caption leading-snug text-muted">
        {online ? (
          t("ask.composer.hint")
        ) : (
          <>
            <SignalOffIcon size={16} className="mt-px text-clay" />
            <span>{t("ask.composer.offline")}</span>
          </>
        )}
      </p>
    </form>
  );
}
