// The Ask Exo Crop conversation: one list of turns per field, kept in memory only.
// It survives a switch between workspace views (the views remount on every switch) and an answer
// that arrives while another view is open still lands here. A reload starts fresh; nothing is
// written to storage or sent anywhere. Client only: imported by AskView ("use client").

import { useSyncExternalStore } from "react";

import { missingSources, type FieldInfo } from "@/components/shared/fieldMeta";
import type { AskAnswer, AskResult } from "@/components/shared/routes";
import type { TFunction } from "@/lib/i18n/translate";
import type { SavedAnswer, Source } from "@/lib/types";

/** The route accepts 1 to 500 characters (src/app/api/ask/route.ts). */
export const MAX_QUESTION = 500;

/** The label every answer carries; the route sends the same words as `label`. */
export const ANSWER_LABEL = "AI-written from NASA data";

/** The message of a turn whose answer could not be read; TurnView shows it in the page language. */
export const UNREADABLE_ANSWER = "The answer came back in a form we could not read. Try a suggested question.";

/**
 * Questions any field's numbers can answer. They are not saved in the field file, so they go to
 * POST /api/ask and need internet. Wording is kept clear of the saved questions.
 */
export function genericQuestions(t: TFunction): readonly string[] {
  return [t("ask.q.bare"), t("ask.q.dry"), t("ask.q.agent")];
}

/**
 * Questions built from what is known about one place, for a field with no saved answers (a live
 * field: any point on Earth). Like GENERIC_QUESTIONS they go to POST /api/ask and need internet.
 * A question is left out when the public service it leans on had nothing for this spot, so the
 * grower is never offered one we already know cannot be answered from data.
 */
export function placeQuestions(info: FieldInfo, t: TFunction): string[] {
  const questions: string[] = [];
  if (missingSources(info, "risky-seasons").length === 0) questions.push(t("ask.q.dryStart"));
  questions.push(missingSources(info, "soil").length === 0 ? t("ask.q.soil") : t("ask.q.climate"));
  if (missingSources(info, "water-trend").length === 0) questions.push(t("ask.q.rain"));
  if (missingSources(info, "forecast").length === 0) questions.push(t("ask.q.forecast"));
  const inUs = info.units === "us";
  questions.push(inUs ? t("ask.q.agent") : t("ask.q.agronomist"));
  return questions;
}

type AskFailure = Extract<AskResult, { ok: false }>;

export type Turn =
  | { id: number; question: string; status: "pending" }
  | {
      id: number;
      question: string;
      status: "answered";
      answer: AskAnswer;
      /** True when the answer was read from field.savedAnswers in the browser (no network call). */
      local: boolean;
    }
  | { id: number; question: string; status: "failed"; reason: AskFailure["reason"]; message: string };

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type NewTurn = DistributiveOmit<Turn, "id">;

// ---------------------------------------------------------------------------
// Shape checks. The field file is typed, but it is pipeline output: check before drawing.

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isSource(value: unknown): value is Source {
  return (
    isRecord(value) &&
    typeof value.dataset === "string" &&
    value.dataset.trim().length > 0 &&
    typeof value.provider === "string" &&
    typeof value.url === "string"
  );
}

export function cleanSources(value: unknown): Source[] {
  return Array.isArray(value) ? value.filter(isSource) : [];
}

/** Same normalisation as the route, so "identical question" means the same thing on both sides. */
export function normaliseQuestion(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The saved answers that are complete enough to show, without repeats. */
export function usableSavedAnswers(value: unknown): SavedAnswer[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: SavedAnswer[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.question !== "string" || typeof item.answer !== "string") continue;
    const question = item.question.trim();
    const answer = item.answer.trim();
    const key = normaliseQuestion(question);
    if (!key || !answer || seen.has(key)) continue;
    seen.add(key);
    out.push({ question, answer, sources: cleanSources(item.sources) });
  }
  return out;
}

/** The saved answer whose question is the same words as `question` (case and punctuation aside). */
export function findSavedAnswer(saved: readonly SavedAnswer[], question: string): SavedAnswer | undefined {
  const key = normaliseQuestion(question);
  return key ? saved.find((s) => normaliseQuestion(s.question) === key) : undefined;
}

/** A saved answer as an answer card: same shape the route returns for mode "saved". */
export function savedAsAnswer(saved: SavedAnswer, matchedQuestion?: string): AskAnswer {
  return { mode: "saved", answer: saved.answer, sources: saved.sources, label: ANSWER_LABEL, matchedQuestion };
}

/** A route answer with its loose ends tied: text trimmed, sources checked, label always present. */
function tidyAnswer(data: AskAnswer): AskAnswer | null {
  if (typeof data.answer !== "string" || !data.answer.trim()) return null;
  return {
    mode: data.mode,
    answer: data.answer.trim(),
    sources: cleanSources(data.sources),
    label: typeof data.label === "string" && data.label.trim() ? data.label.trim() : ANSWER_LABEL,
    matchedQuestion:
      typeof data.matchedQuestion === "string" && data.matchedQuestion.trim() ? data.matchedQuestion.trim() : undefined,
  };
}

// ---------------------------------------------------------------------------
// The store. Written only from event handlers and settled requests, never during render.

const EMPTY: readonly Turn[] = [];
const byField = new Map<string, readonly Turn[]>();
const listeners = new Set<() => void>();
let lastId = 0;

const read = (fieldId: string): readonly Turn[] => byField.get(fieldId) ?? EMPTY;

function write(fieldId: string, turns: readonly Turn[]) {
  if (turns.length === 0) byField.delete(fieldId);
  else byField.set(fieldId, turns);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const serverSnapshot = () => EMPTY;

/** This field's turns, oldest first. Empty on the server and on first load. */
export function useConversation(fieldId: string): readonly Turn[] {
  return useSyncExternalStore(subscribe, () => read(fieldId), serverSnapshot);
}

/**
 * Adds a turn at the bottom and returns its id. An earlier turn for the same question is dropped
 * when it failed (this is the retry) or was read from the saved file (this is a repeat), so the
 * conversation does not fill with copies.
 */
export function addTurn(fieldId: string, turn: NewTurn): number {
  const id = ++lastId;
  const key = normaliseQuestion(turn.question);
  const kept = read(fieldId).filter((t) => {
    if (normaliseQuestion(t.question) !== key) return true;
    return !(t.status === "failed" || (t.status === "answered" && t.local));
  });
  write(fieldId, [...kept, { ...turn, id }]);
  return id;
}

/**
 * Fills in a pending turn with the route's result and returns how it ended: "answered" or "failed".
 * Returns null when the turn is gone (the conversation was cleared while the request was out), so
 * the caller can drop the result. A route reply that cannot be read settles as "failed".
 */
export function settleTurn(fieldId: string, id: number, result: AskResult): "answered" | "failed" | null {
  const turns = read(fieldId);
  const pending = turns.find((t) => t.id === id && t.status === "pending");
  if (!pending) return null;
  const answer = result.ok ? tidyAnswer(result.data) : null;
  let settled: Turn;
  if (answer) {
    settled = { id, question: pending.question, status: "answered", answer, local: false };
  } else if (!result.ok) {
    settled = { id, question: pending.question, status: "failed", reason: result.reason, message: result.message };
  } else {
    settled = {
      id,
      question: pending.question,
      status: "failed",
      reason: "failed",
      message: UNREADABLE_ANSWER,
    };
  }
  write(
    fieldId,
    turns.map((t) => (t.id === id ? settled : t)),
  );
  return settled.status === "answered" ? "answered" : "failed";
}

export function clearConversation(fieldId: string) {
  write(fieldId, EMPTY);
}

// ---------------------------------------------------------------------------
// Whether the browser reports a connection. True on the server and until the browser says otherwise.

function subscribeOnline(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}
