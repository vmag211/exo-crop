// The left column of Ask Exo Crop: the field's saved questions first (answered in the browser, no
// network), then questions that go to the live route and need internet. A field with no saved
// answers (a live field) skips the saved list and gets questions built from its place instead.
// Client only (imported by AskView).

import { OrbitMark, SignalIcon, SignalOffIcon } from "@/components/ask/AskIcons";
import { ANSWER_LABEL, normaliseQuestion } from "@/components/ask/conversation";
import { Icon } from "@/components/shared/Icon";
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
  hint,
}: {
  question: string;
  /** Already in the conversation. */
  asked: boolean;
  /** Looks and reads as unavailable but stays focusable, so focus is never lost on click. */
  disabled?: boolean;
  onPick: () => void;
  /** Only said when something is wrong (offline); the section captions carry saved versus live. */
  hint?: React.ReactNode;
}) {
  const tone = asked
    ? "border-sage bg-teal-soft"
    : "border-line bg-paper hover:border-sage hover:bg-teal-soft " +
      "aria-disabled:hover:border-line aria-disabled:hover:bg-paper";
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
          <span className="block text-body font-medium leading-snug tracking-[-0.01em] text-loam">{question}</span>
          {hint ? <span className="mt-1.5 flex items-center gap-1.5 text-caption leading-none text-muted">{hint}</span> : null}
        </span>
        {asked ? (
          <>
            <Icon name="check" size={16} className="mt-0.5 text-teal" />
            <span className="sr-only">Already in the conversation</span>
          </>
        ) : (
          <Icon
            name="arrowRight"
            size={16}
            className="mt-0.5 text-teal opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 group-aria-disabled:group-hover:opacity-0"
          />
        )}
      </button>
    </li>
  );
}

export function Suggestions({
  saved,
  generic,
  placeAware = false,
  turnKeys,
  online,
  busy,
  onSaved,
  onLive,
}: {
  saved: readonly SavedAnswer[];
  /** Questions for the live route: generic ones, or built from the place when `placeAware`. */
  generic: readonly string[];
  /** The field has no saved answers, so `generic` was built from what is known about its place. */
  placeAware?: boolean;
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
      {saved.length > 0 ? (
        <section aria-labelledby="ask-saved-heading">
          <h3 id="ask-saved-heading" className="text-h4">
            Saved for your field
          </h3>
          <p className="mt-1.5 flex items-start gap-1.5 text-small leading-snug text-muted">
            <OrbitMark size={16} className="mt-0.5 text-teal" />
            <span>{ANSWER_LABEL}. Works without internet.</span>
          </p>
          <ul className="mt-3 space-y-2">
            {saved.map((s) => (
              <Suggestion
                key={s.question}
                question={s.question}
                asked={turnKeys.has(normaliseQuestion(s.question))}
                onPick={() => onSaved(s)}
              />
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="ask-live-heading">
        <h3 id="ask-live-heading" className="text-h4">
          {placeAware ? "Questions for this spot" : "Ask live"}
        </h3>
        <p className="mt-1.5 flex items-start gap-1.5 text-small leading-snug text-muted">
          {online ? <SignalIcon size={16} className="mt-0.5" /> : <SignalOffIcon size={16} className="mt-0.5 text-clay" />}
          <span>
            {online
              ? placeAware
                ? "Answered live from this spot's data. Needs internet; there are no saved answers here."
                : "These need internet."
              : "You are offline, so these cannot be answered right now."}
          </span>
        </p>
        <ul className="mt-3 space-y-2">
          {generic.map((question) => (
            <Suggestion
              key={question}
              question={question}
              asked={turnKeys.has(normaliseQuestion(question))}
              disabled={busy}
              onPick={() => onLive(question)}
              hint={
                online ? undefined : (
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
