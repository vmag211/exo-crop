// The left column of Ask Exo Crop: the field's saved questions first (answered in the browser, no
// network), then a few generic questions that go to the live route and need internet.
// Client only (imported by AskView).

import { OrbitMark, SavedIcon, SignalIcon, SignalOffIcon } from "@/components/ask/AskIcons";
import { ANSWER_LABEL, normaliseQuestion } from "@/components/ask/conversation";
import { Icon } from "@/components/shared/Icon";
import { EmptyState } from "@/components/shared/States";
import type { SavedAnswer } from "@/lib/types";

const ITEM =
  "group flex w-full items-start gap-2.5 rounded-control border px-3.5 py-3 text-left " +
  "transition-[background-color,border-color,transform] duration-150 active:scale-[0.99] " +
  "aria-disabled:cursor-not-allowed aria-disabled:opacity-55 aria-disabled:active:scale-100";

function Suggestion({
  question,
  asked,
  disabled = false,
  onPick,
  tag,
}: {
  question: string;
  /** Already in the conversation. */
  asked: boolean;
  /** Looks and reads as unavailable but stays focusable, so focus is never lost on click. */
  disabled?: boolean;
  onPick: () => void;
  tag: React.ReactNode;
}) {
  const tone = asked ? "border-sage bg-sage-soft" : "border-line bg-paper hover:border-sage hover:bg-sage-soft";
  return (
    <li>
      <button
        type="button"
        aria-disabled={disabled || undefined}
        onClick={() => {
          if (!disabled) onPick();
        }}
        className={`${ITEM} ${tone}`}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium leading-snug text-loam">{question}</span>
          <span className="mt-1.5 flex items-center gap-1.5 text-[13px] leading-none text-muted">{tag}</span>
        </span>
        {asked ? (
          <>
            <Icon name="check" size={16} className="mt-0.5 text-field-green" />
            <span className="sr-only">Already in the conversation</span>
          </>
        ) : (
          <Icon
            name="arrowRight"
            size={16}
            className="mt-0.5 text-field-green opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
          />
        )}
      </button>
    </li>
  );
}

export function Suggestions({
  saved,
  generic,
  turnKeys,
  online,
  busy,
  onSaved,
  onLive,
}: {
  saved: readonly SavedAnswer[];
  generic: readonly string[];
  /** normaliseQuestion of every question already answered in the conversation. */
  turnKeys: ReadonlySet<string>;
  online: boolean;
  /** A live answer is on its way; live suggestions wait for it. */
  busy: boolean;
  onSaved: (saved: SavedAnswer) => void;
  onLive: (question: string) => void;
}) {
  return (
    <div className="space-y-7">
      <section aria-labelledby="ask-saved-heading">
        <h3 id="ask-saved-heading" className="font-display text-[18px] font-semibold tracking-tight">
          Saved for your field
        </h3>
        <p className="mt-1 flex items-start gap-1.5 text-[13px] leading-snug text-muted">
          <OrbitMark size={16} className="mt-px text-field-green" />
          <span>{ANSWER_LABEL}. Works without internet.</span>
        </p>
        {saved.length > 0 ? (
          <ul className="mt-3 space-y-2">
            {saved.map((s) => (
              <Suggestion
                key={s.question}
                question={s.question}
                asked={turnKeys.has(normaliseQuestion(s.question))}
                onPick={() => onSaved(s)}
                tag={
                  <>
                    <SavedIcon size={16} />
                    Saved answer
                  </>
                }
              />
            ))}
          </ul>
        ) : (
          <EmptyState className="mt-3" title="No saved answers yet">
            This field has none saved, so only the questions below work, and they need internet.
          </EmptyState>
        )}
      </section>

      <section aria-labelledby="ask-live-heading">
        <h3 id="ask-live-heading" className="font-display text-[18px] font-semibold tracking-tight">
          Ask live
        </h3>
        <p className="mt-1 flex items-start gap-1.5 text-[13px] leading-snug text-muted">
          {online ? <SignalIcon size={16} className="mt-px" /> : <SignalOffIcon size={16} className="mt-px text-clay" />}
          <span>{online ? "These need internet." : "You are offline, so these cannot be answered right now."}</span>
        </p>
        <ul className="mt-3 space-y-2">
          {generic.map((question) => (
            <Suggestion
              key={question}
              question={question}
              asked={turnKeys.has(normaliseQuestion(question))}
              disabled={busy}
              onPick={() => onLive(question)}
              tag={
                online ? (
                  <>
                    <SignalIcon size={16} />
                    Live answer, needs internet
                  </>
                ) : (
                  <>
                    <SignalOffIcon size={16} />
                    Needs internet
                  </>
                )
              }
            />
          ))}
        </ul>
      </section>
    </div>
  );
}
