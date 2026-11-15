// Spanish for data-driven text: the frozen JSON in data/ and live analyses.
//
// Frozen files: scripts/translate-data.mjs writes a companion per data file,
// data/i18n/es/<same path>.json = { "English": "Spanish" }. localizeData swaps each prose string
// (the keys in ./data-keys.json) for its Spanish entry; a string with no entry stays English.
//
// Live fields (any point on Earth, analysed on demand): their sentences are built from templates
// at run time, so there is no companion. translateStrings asks Claude for the missing ones, once per
// string (results are cached), reusing every frozen companion as a translation memory. With no key
// or no network the text simply stays English. The key is read from process.env only, never logged.
//
// Server-only (node:fs).

import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

import { cacheLife } from "next/cache";

import { DATA_DIR } from "@/lib/data";

import RULES from "./data-keys.json";
import type { Locale } from "./locales";

export type TranslationMap = Record<string, string>;

const KEYS = new Set<string>(RULES.keys);
const SKIP_UNDER = new Set<string>(RULES.skipUnder);
const META_KEYS = new Set<string>(RULES.metaKeys);

const I18N_DIR = path.join(DATA_DIR, "i18n");

/** Same test as the script: has a word, not a URL. */
function isProse(s: string): boolean {
  const t = s.trim();
  return /[A-Za-z]{2}/.test(t) && !/^https?:\/\//.test(t);
}

type Walk = { key: string | null; inMeta: boolean };

function wanted(walk: Walk): boolean {
  return walk.inMeta ? walk.key !== null && META_KEYS.has(walk.key) : walk.key === null || KEYS.has(walk.key);
}

/** Calls `visit` on every translatable string, and rebuilds the value with what it returns. */
function mapProse(value: unknown, visit: (s: string) => string, walk: Walk = { key: null, inMeta: false }): unknown {
  if (Array.isArray(value)) return value.map((item) => mapProse(item, visit, walk));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (k === "_meta") out[k] = mapProse(v, visit, { key: null, inMeta: true });
      else if (SKIP_UNDER.has(k)) out[k] = v;
      else out[k] = mapProse(v, visit, { key: k, inMeta: walk.inMeta });
    }
    return out;
  }
  if (typeof value === "string" && wanted(walk) && isProse(value)) return visit(value);
  return value;
}

/** The value with every prose string swapped for its translation, where one exists. */
export function localizeData<T>(value: T, map: TranslationMap): T {
  if (Object.keys(map).length === 0) return value;
  return mapProse(value, (s) => map[s] ?? s) as T;
}

/** Every prose string of a value (what a live field needs translated). */
export function proseStrings(value: unknown): string[] {
  const out = new Set<string>();
  mapProse(value, (s) => {
    out.add(s);
    return s;
  });
  return [...out];
}

async function readMap(file: string): Promise<TranslationMap> {
  try {
    const parsed: unknown = JSON.parse(await readFile(file, "utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as TranslationMap) : {};
  } catch {
    // Missing or broken companion: English fallback.
    return {};
  }
}

/** The companion for one data file ("fields/union-corn.json", "glossary.json"); {} for English or none. */
export async function loadTranslations(relpath: string, locale: Locale): Promise<TranslationMap> {
  "use cache";
  cacheLife("max");
  if (locale === "en") return {};
  return readMap(path.join(I18N_DIR, locale, relpath));
}

/** Every companion of a language merged: the translation memory for live fields. */
async function loadMemory(locale: Locale): Promise<TranslationMap> {
  "use cache";
  cacheLife("max");
  if (locale === "en") return {};
  const merged: TranslationMap = {};
  for (const dir of ["", "fields", "maps"]) {
    const full = path.join(I18N_DIR, locale, dir);
    let names: string[] = [];
    try {
      names = (await readdir(full)).filter((f) => f.endsWith(".json"));
    } catch {
      continue;
    }
    for (const name of names) Object.assign(merged, await readMap(path.join(full, name)));
  }
  return merged;
}

// ---------------------------------------------------------------------------
// Live translation (Claude), for text built at run time by the live analyser.

// Anthropic Messages API, called with fetch (no SDK): https://docs.anthropic.com/en/api/messages
const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-sonnet-5-5";
const BATCH = 40;
const TIMEOUT_MS = 60_000;

const SYSTEM = `You translate the text of Exo Crop, a farm-planning tool built on NASA satellite data, from English into Spanish for farmers.
Write natural, plain Latin-American Spanish, as a local extension technician would speak to a grower, using "usted". Keep it as short and clear as the English.
Vocabulary: corn = maíz, maize = maíz, soybean = soya, wheat = trigo, double-crop soybean = soya de segunda siembra, sorghum = sorgo, cotton = algodón, rice = arroz, beans = frijol, cover crop = cultivo de cobertura, cereal rye = centeno, field = campo, rotation = rotación, planting = siembra, harvest = cosecha, frost = helada, dry spell = período seco.
Never translate dataset, product or agency names (NASA POWER, SMAP, MODIS, Landsat, SSURGO, USDA Cropland Data Layer, CropScape, Open-Meteo, NASA, USDA, FAO), place names or "Exo Crop".
Keep every number, unit symbol, date, arrow (→) and symbol exactly as written.
You get a JSON array of strings. Reply with only a JSON object {"t": [...]} holding the Spanish strings in the same order, one per input.`;

async function claudeBatch(apiKey: string, strings: string[]): Promise<string[] | null> {
  try {
    const res = await fetch(ANTHROPIC_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-beta": "server-side-fallback-2026-07-01",
      },
      body: JSON.stringify({
        model: MODEL,
        fallbacks: "default",
        max_tokens: 16000,
        system: SYSTEM,
        thinking: { type: "between_tools" },
        output_config: {
          effort: "low",
          format: {
            type: "json_schema",
            schema: {
              type: "object",
              properties: { t: { type: "array", items: { type: "string" } } },
              required: ["t"],
              additionalProperties: false,
            },
          },
        },
        messages: [{ role: "user", content: JSON.stringify(strings) }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { stop_reason?: string; content?: { type: string; text?: string }[] };
    if (data.stop_reason === "refusal") return null;
    const text = (data.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
    const out = (JSON.parse(text) as { t?: unknown }).t;
    return Array.isArray(out) && out.length === strings.length && out.every((s) => typeof s === "string") ? out : null;
  } catch {
    return null;
  }
}

/**
 * Translations for a list of strings: the frozen companions first, then Claude for the rest.
 * Cached per list, so a live field is translated once. Anything that fails stays English.
 */
export async function translateStrings(strings: string[], locale: Locale): Promise<TranslationMap> {
  "use cache";
  cacheLife("hours");
  if (locale === "en" || strings.length === 0) return {};
  const memory = await loadMemory(locale);
  const out: TranslationMap = {};
  const missing: string[] = [];
  for (const s of strings) {
    if (memory[s]) out[s] = memory[s];
    else missing.push(s);
  }
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey || missing.length === 0) return out;
  const batches: string[][] = [];
  for (let i = 0; i < missing.length; i += BATCH) batches.push(missing.slice(i, i + BATCH));
  const results = await Promise.all(batches.map((batch) => claudeBatch(apiKey, batch)));
  results.forEach((result, b) => result?.forEach((es, i) => (out[batches[b][i]] = es)));
  return out;
}
