"use client";

// Ask Exo Crop (?view=ask). Two columns: suggested questions on the left, the conversation on the
// right with the question box at the bottom.
//
// - A saved question is answered straight from field.savedAnswers in the browser: no network call,
//   so it works fully offline. A typed question that is word for word a saved one is answered the
//   same way (the route would return that saved answer anyway).
// - Any other typed question, and the live suggestions, call ask() (POST /api/ask) and need
//   internet. A failed question keeps its text in the box so it can be sent again.
// - A live field (any point on Earth) has no saved answers: its suggestions are built from what is
//   known about the place (placeQuestions), and every answer comes from the live route.
// - ?q= (from "Ask about this") fills the box and focuses it; it never sends by itself.
// - The conversation lives in memory (conversation.ts), so it survives a switch between views and
//   is lost on reload.

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { OrbitMark } from "@/components/ask/AskIcons";
import { Composer } from "@/components/ask/Composer";
import {
  MAX_QUESTION,
  genericQuestions,
  addTurn,
  clearConversation,
  findSavedAnswer,
  normaliseQuestion,
  placeQuestions,
  savedAsAnswer,
  settleTurn,
  useConversation,
  useOnline,
  usableSavedAnswers,
} from "@/components/ask/conversation";
import { Suggestions } from "@/components/ask/Suggestions";
import { TurnView } from "@/components/ask/TurnView";
import { Button } from "@/components/shared/Button";
import { fieldInfo } from "@/components/shared/fieldMeta";
import { Icon } from "@/components/shared/Icon";
import { ask } from "@/components/shared/routes";
import { useLocale, useT } from "@/lib/i18n/client";
import type { LoadedField } from "@/lib/content";
import type { SavedAnswer } from "@/lib/types";

export type AskViewProps = { field: LoadedField };

export function AskView({ field }: AskViewProps) {
  const t = useT();
  const locale = useLocale();
  const fieldId = field.id;
  const turns = useConversation(fieldId);
  const online = useOnline();
  const saved = useMemo(() => usableSavedAnswers(field.savedAnswers), [field.savedAnswers]);
  const info = useMemo(() => fieldInfo(field, locale), [field, locale]);
  // Saved answers are written for the example fields. Without any, offer questions that fit the place.
  const placeAware = saved.length === 0;
  const liveQuestions = useMemo(() => (placeAware ? placeQuestions(info, t) : genericQuestions(t)), [placeAware, info, t]);

  const busy = turns.some((turn) => turn.status === "pending");
  const turnKeys = useMemo(
    () => new Set(turns.filter((t) => t.status === "answered").map((t) => normaliseQuestion(t.question))),
    [turns],
  );

  // ?q= prefill. The value is applied when it first appears or changes, never re-applied on its own,
  // so the grower can edit or empty the box afterwards.
  const prefill = (useSearchParams().get("q") ?? "").trim().slice(0, MAX_QUESTION);
  const [draft, setDraft] = useState(prefill);
  const [appliedPrefill, setAppliedPrefill] = useState(prefill);
  if (prefill !== appliedPrefill) {
    setAppliedPrefill(prefill);
    if (prefill) setDraft(prefill);
  }
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (prefill) inputRef.current?.focus({ preventScroll: true });
  }, [prefill]);

  // Bring the newest turn into view when one is added or its answer arrives, but not on first render.
  const last = turns[turns.length - 1];
  const lastKey = last ? `${last.id}:${last.status}` : "";
  const lastRef = useRef<HTMLLIElement>(null);
  const previousKey = useRef<string | null>(null);
  useEffect(() => {
    const before = previousKey.current;
    previousKey.current = lastKey;
    if (before === null || !lastKey || lastKey === before) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    lastRef.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  }, [lastKey]);

  function showSaved(answer: SavedAnswer) {
    addTurn(fieldId, { question: answer.question, status: "answered", answer: savedAsAnswer(answer), local: true });
  }

  /** `typed`: the question came from the box, so its text returns there if the answer fails. */
  async function send(raw: string, typed: boolean) {
    const question = raw.trim();
    if (!question || question.length > MAX_QUESTION) return;

    const match = findSavedAnswer(saved, question);
    if (match) {
      showSaved(match);
      if (typed) setDraft("");
      return;
    }
    if (busy) return;

    if (typed) setDraft("");
    const id = addTurn(fieldId, { question, status: "pending" });
    const result = await ask(fieldId, question, undefined, locale);
    const settled = settleTurn(fieldId, id, result);
    if (settled === "failed" && typed) setDraft((current) => (current.trim() ? current : question));
  }

  function retry(question: string) {
    // Nothing is cleared or sent while another answer is on its way; send() would drop the retry.
    if (busy) return;
    // A retry of what is in the box takes it from there, and puts it back if it fails again.
    const fromBox = normaliseQuestion(draft) === normaliseQuestion(question);
    if (fromBox) setDraft("");
    void send(question, fromBox);
  }

  function clear() {
    clearConversation(fieldId);
    inputRef.current?.focus({ preventScroll: true });
  }

  return (
    <section aria-labelledby="ask-heading">
      <header>
        <p className="eyebrow">{info.place}</p>
        <h1 id="ask-heading" className="mt-3 text-h1">
          {t("ask.heading")}
        </h1>
        <p className="mt-3 max-w-[34em] text-lede text-loam-2">
          {info.live ? t("ask.lede.live") : t("ask.lede.field", { name: field.name })}
        </p>
      </header>

      <div className="mt-6 grid grid-cols-1 gap-8 md:mt-8 lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[17.5rem_minmax(0,1fr)]">
        <aside aria-labelledby="ask-suggested-heading" className="-mx-1 self-start px-1 pb-2 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto">
          <h2 id="ask-suggested-heading" className="sr-only">
            {t("ask.suggested.heading")}
          </h2>
          <Suggestions
            saved={saved}
            generic={liveQuestions}
            placeAware={placeAware}
            turnKeys={turnKeys}
            online={online}
            busy={busy}
            onSaved={showSaved}
            onLive={(question) => void send(question, false)}
          />
        </aside>

        <div className="flex min-w-0 flex-col lg:min-h-[34rem]">
          <div className="flex min-h-10 items-center justify-between gap-4">
            <h2 className="text-h4">{t("ask.conversation")}</h2>
            {turns.length > 0 ? (
              <Button variant="secondary" size="sm" onClick={clear}>
                <Icon name="close" size={16} />
                {t("ask.clear")}
              </Button>
            ) : null}
          </div>

          <div className="mt-4 flex-1">
            {turns.length === 0 ? (
              <div className="flex flex-col items-start gap-3 rounded-card border border-dashed border-line bg-paper/60 px-5 py-6 sm:px-8 sm:py-9">
                <span className="flex size-11 items-center justify-center rounded-full bg-teal-soft text-teal">
                  <OrbitMark size={24} />
                </span>
                <p className="text-h3">{info.live ? t("ask.empty.live") : t("ask.empty.field", { name: field.name })}</p>
                <p className="max-w-[30em] text-body text-loam-2">{t("ask.empty.hint")}</p>
              </div>
            ) : null}
            <ol aria-live="polite" aria-relevant="additions text" className="space-y-6">
              {turns.map((turn) => (
                <TurnView
                  key={turn.id}
                  turn={turn}
                  onRetry={retry}
                  busy={busy}
                  live={info.live}
                  ref={turn === last ? lastRef : undefined}
                />
              ))}
            </ol>
          </div>

          <div className="sticky bottom-0 mt-6 bg-cream pb-[max(1rem,env(safe-area-inset-bottom))] pt-1">
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-6 h-6 bg-linear-to-t from-cream to-cream/0" />
            <Composer
              value={draft}
              onChange={setDraft}
              onSubmit={() => void send(draft, true)}
              busy={busy}
              online={online}
              inputRef={inputRef}
            />
            <p className="mt-3 text-caption text-muted">
              {t("ask.note.main", {
                place: info.live ? t("ask.note.spot") : t("ask.note.field"),
                agent: info.units === "us" ? t("ask.agent.extension") : t("ask.agent.agronomist"),
              })}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
