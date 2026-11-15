// POST /api/ask: "Ask Exo Crop" (F7).
// Body: { fieldId: string (a frozen slug or a live id such as "p-34980-n80470"), question: string (1-500 chars), context?: string | object, lang?: "en" | "es" }
// 200:  { mode: "saved" | "live", answer, sources, label: "AI-written from NASA data", matchedQuestion? }
// 400 bad input · 404 unknown field · 502 live answer failed and no saved answer fits · 503 no key and no saved answer fits
//
// Order: a close savedAnswer match is returned straight away (offline demo, no API cost).
// Otherwise Claude answers from data/fields/<id>.json only; if the key is missing, the network
// fails or Claude declines, the closest saved answer is returned when it is close enough.
// The API key is read from process.env only and is never logged or returned.
// lang "es": the field (and its saved answers) is read in Spanish (data/i18n/es/, English fallback per
// string), a saved question matches in either language, Claude is told to answer in Spanish and the
// error messages are Spanish. Missing or unknown lang means English.

import type { NextRequest } from "next/server";

import { ANSWER_LABEL, SYSTEM_PROMPT, buildUserMessage, collectSources } from "@/lib/ai/prompt";
import { loadField } from "@/lib/content";
import { toLocale, type Locale } from "@/lib/i18n/locales";
import type { Field, SavedAnswer, Source } from "@/lib/types";

// Anthropic Messages API, called with fetch (no SDK): https://docs.anthropic.com/en/api/messages
const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";
const MODEL = "claude-sonnet-5-5";
const MAX_TOKENS = 400;
const TIMEOUT_MS = 20_000;

const MAX_QUESTION = 500;
const MAX_CONTEXT = 1500;
/** Similarity at or above which a saved answer is used without calling Claude. */
const SAVED_DIRECT = 0.8;
/** Looser threshold used only when the live call is impossible or failed. */
const SAVED_FALLBACK = 0.5;
const FIELD_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

type AskResponse = {
  mode: "saved" | "live";
  answer: string;
  sources: Source[];
  label: typeof ANSWER_LABEL;
  matchedQuestion?: string;
};

export const maxDuration = 30;

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error(400, "bad_json", "Send a JSON body: { fieldId, question }.");
  }
  if (!body || typeof body !== "object") return error(400, "bad_body", "Send a JSON body: { fieldId, question }.");
  const { fieldId, question: rawQuestion, context: rawContext, lang: rawLang } = body as Record<string, unknown>;
  const locale = toLocale(rawLang);
  const say = (key: keyof (typeof MESSAGES)["en"]) => MESSAGES[locale][key];

  if (typeof fieldId !== "string" || !FIELD_ID.test(fieldId)) {
    return error(400, "bad_field_id", "fieldId must be a field id such as \"union-corn\".");
  }
  if (typeof rawQuestion !== "string") return error(400, "bad_question", "question must be a string.");
  const question = rawQuestion.trim();
  if (question.length < 1 || question.length > MAX_QUESTION) {
    return error(400, "bad_question", `question must be 1-${MAX_QUESTION} characters.`);
  }
  const context = normaliseContext(rawContext);
  if (rawContext != null && typeof rawContext !== "string" && (typeof rawContext !== "object" || Array.isArray(rawContext))) {
    return error(400, "bad_context", "context must be a string or a JSON object.");
  }

  let field: Field | null;
  let englishSaved: SavedAnswer[] = [];
  try {
    // A frozen id reads data/fields/<id>.json; a live id ("p-34980-n80470") is analysed on demand and cached.
    field = await loadField(fieldId, locale);
    // The English saved questions too, so an English question still finds its (translated) answer.
    if (field && locale !== "en") englishSaved = (await loadField(fieldId))?.savedAnswers ?? [];
  } catch {
    return error(500, "field_data_invalid", `The data file for field "${fieldId}" could not be read.`);
  }
  if (!field) return error(404, "field_not_found", `No field with id "${fieldId}".`);

  const best = bestSavedAnswer(field.savedAnswers ?? [], question, englishSaved);
  if (best && best.score >= SAVED_DIRECT) return Response.json(savedResponse(best.saved));

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    if (best && best.score >= SAVED_FALLBACK) return Response.json(savedResponse(best.saved));
    return error(503, "live_unavailable", say("unavailable"), suggestions(field));
  }

  const live = await askClaude(apiKey, field, question, context, locale);
  if (live.ok) {
    const response: AskResponse = {
      mode: "live",
      answer: live.text,
      sources: citedSources(field, live.text),
      label: ANSWER_LABEL,
    };
    return Response.json(response);
  }

  console.warn(`[api/ask] live answer failed: ${live.reason}`);
  if (best && best.score >= SAVED_FALLBACK) return Response.json(savedResponse(best.saved));
  return error(502, "live_failed", say("failed"), suggestions(field));
}

// ---------------------------------------------------------------------------
// Claude call

type LiveResult = { ok: true; text: string } | { ok: false; reason: string };

type MessagesResponse = {
  content?: { type: string; text?: string }[];
  stop_reason?: string | null;
};

/** Added after the system prompt for a Spanish answer. */
const SPANISH_INSTRUCTION =
  "Answer in Spanish: natural, plain Latin-American Spanish for a farmer, using \"usted\". Keep dataset names (NASA POWER, SMAP, USDA Cropland Data Layer...) as they are. Keep numbers and units as in the data.";

const MESSAGES = {
  en: {
    unavailable: "Live answers need internet. Try a suggested question.",
    failed: "Couldn't get an answer. Try a suggested question.",
  },
  es: {
    unavailable: "Las respuestas en vivo necesitan internet. Pruebe una pregunta sugerida.",
    failed: "No pudimos obtener una respuesta. Pruebe una pregunta sugerida.",
  },
} satisfies Record<Locale, Record<string, string>>;

async function askClaude(apiKey: string, field: Field, question: string, context: string | undefined, locale: Locale): Promise<LiveResult> {
  let res: Response;
  try {
    // https://docs.anthropic.com/en/api/messages
    res = await fetch(ANTHROPIC_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": ANTHROPIC_VERSION,
        // Server-side refusal fallback: if a safety classifier declines, the API retries on a
        // suitable model chosen by refusal category, instead of returning no answer.
        "anthropic-beta": "server-side-fallback-2026-07-01",
      },
      body: JSON.stringify({
        model: MODEL,
        fallbacks: "default",
        max_tokens: MAX_TOKENS,
        system: locale === "es" ? `${SYSTEM_PROMPT}\n\n${SPANISH_INSTRUCTION}` : SYSTEM_PROMPT,
        // Short plain-language answers: no extended thinking (between_tools is Sonnet 5.5's
        // thinking-off mode; there are no tools here), low effort for fast replies.
        thinking: { type: "between_tools" },
        output_config: { effort: "low" },
        messages: [{ role: "user", content: buildUserMessage(field, question, context) }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    const name = err instanceof Error ? err.name : "Error";
    return { ok: false, reason: name === "TimeoutError" ? "timeout" : "network error" };
  }

  if (!res.ok) {
    // Read the error type only; never echo the request (it carries the key header).
    let type = "";
    try {
      const j = (await res.json()) as { error?: { type?: string } };
      type = j.error?.type ?? "";
    } catch {
      /* ignore */
    }
    return { ok: false, reason: `HTTP ${res.status}${type ? ` ${type}` : ""}` };
  }

  let data: MessagesResponse;
  try {
    data = (await res.json()) as MessagesResponse;
  } catch {
    return { ok: false, reason: "invalid JSON from API" };
  }
  if (data.stop_reason === "refusal") return { ok: false, reason: "refusal" };

  let text = (data.content ?? [])
    .filter((b) => b.type === "text" && typeof b.text === "string")
    .map((b) => b.text)
    .join("")
    .trim();
  if (data.stop_reason === "max_tokens") text = trimToSentence(text);
  if (!text) return { ok: false, reason: `empty answer (stop_reason ${data.stop_reason ?? "unknown"})` };
  return { ok: true, text };
}

function trimToSentence(text: string): string {
  const end = Math.max(text.lastIndexOf(". "), text.lastIndexOf("! "), text.lastIndexOf("? "));
  if (end > 40) return text.slice(0, end + 1);
  return /[.!?]$/.test(text) ? text : `${text}…`;
}

/** Sources whose dataset name (or a distinctive word of it) appears in the answer; else the first few. */
function citedSources(field: Field, answer: string): Source[] {
  const all = collectSources(field);
  const a = answer.toLowerCase();
  const hit = all.filter((s) => {
    const name = s.dataset.toLowerCase();
    if (a.includes(name)) return true;
    // Acronyms like SMAP, GPM, IMERG, MODIS, CDL, SSURGO, POWER.
    const acronyms = s.dataset.match(/\b[A-Z][A-Z0-9-]{2,}\b/g) ?? [];
    return acronyms.some((w) => a.includes(w.toLowerCase()));
  });
  return hit.length > 0 ? hit : all.slice(0, 3);
}

// ---------------------------------------------------------------------------
// Saved answers (fuzzy match on normalised text)

const STOPWORDS = new Set(
  "a an the is are was were be do does did i my me we our you your it its this that of to in on for with and or what why how when which can could should would will about at by from if so as".split(
    " ",
  ),
);

function normalise(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(text: string): Set<string> {
  return new Set(
    normalise(text)
      .split(" ")
      .filter((w) => w && !STOPWORDS.has(w))
      .map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w)),
  );
}

/** 1 for identical normalised text, otherwise the Dice coefficient of content words. */
function similarity(a: string, b: string): number {
  if (normalise(a) === normalise(b)) return 1;
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let shared = 0;
  for (const w of ta) if (tb.has(w)) shared++;
  return (2 * shared) / (ta.size + tb.size);
}

/** `english` (same order as `saved`) holds the English wording of translated saved questions; either may match. */
function bestSavedAnswer(
  saved: SavedAnswer[],
  question: string,
  english: SavedAnswer[] = [],
): { saved: SavedAnswer; score: number } | null {
  let best: { saved: SavedAnswer; score: number } | null = null;
  for (const [i, s] of saved.entries()) {
    if (typeof s?.question !== "string" || typeof s.answer !== "string") continue;
    const other = english[i]?.question;
    const score = Math.max(similarity(question, s.question), typeof other === "string" ? similarity(question, other) : 0);
    if (!best || score > best.score) best = { saved: s, score };
  }
  return best;
}

function savedResponse(saved: SavedAnswer): AskResponse {
  return {
    mode: "saved",
    answer: saved.answer,
    sources: saved.sources ?? [],
    label: ANSWER_LABEL,
    matchedQuestion: saved.question,
  };
}

function suggestions(field: Field): { suggestions: string[] } {
  return { suggestions: (field.savedAnswers ?? []).map((s) => s.question).filter((q) => typeof q === "string") };
}

// ---------------------------------------------------------------------------
// Helpers

/** string -> trimmed string; plain object -> compact JSON; anything else -> undefined. Capped in length. */
function normaliseContext(raw: unknown): string | undefined {
  if (typeof raw === "string") return raw.trim().slice(0, MAX_CONTEXT) || undefined;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    try {
      return JSON.stringify(raw).slice(0, MAX_CONTEXT);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function error(status: number, code: string, message: string, extra?: Record<string, unknown>) {
  return Response.json({ error: { code, message }, ...extra }, { status });
}
