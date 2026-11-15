#!/usr/bin/env node
// Spanish companions for the frozen data: data/i18n/es/<same path>.json, one per data file.
//
// Each companion is a plain map { "English sentence": "Spanish sentence" } of the prose strings in
// that data file (the keys listed in src/lib/i18n/data-keys.json: headlines, reasons, strategy text,
// saved answers, glossary...). At load time src/lib/i18n/data.ts swaps each string for its Spanish
// one; a string with no entry stays English, so a half-translated file still works. The English
// data is never edited. The companions are committed, so the Spanish demo runs offline.
//
// Re-runnable: only strings that have no Spanish yet are sent to Claude, and strings already
// translated in any other companion are reused (same English -> same Spanish everywhere).
//
//   node --env-file=.env.local scripts/translate-data.mjs              # every data file, missing strings only
//   node --env-file=.env.local scripts/translate-data.mjs --dry-run    # count what is missing, call nothing
//   node --env-file=.env.local scripts/translate-data.mjs fields/beijing-wheat.json   # just these files
//   node --env-file=.env.local scripts/translate-data.mjs --prune      # also drop entries no longer in the data
//
// The key is read from process.env.ANTHROPIC_API_KEY only (never printed). Plain Node ESM, no dependencies.

import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "data");
const OUT = path.join(DATA, "i18n", "es");
const RULES = JSON.parse(await readFile(path.join(ROOT, "src/lib/i18n/data-keys.json"), "utf8"));
const KEYS = new Set(RULES.keys);
const SKIP_UNDER = new Set(RULES.skipUnder);
const META_KEYS = new Set(RULES.metaKeys);

// Anthropic Messages API, raw fetch (as in src/app/api/ask/route.ts): https://docs.anthropic.com/en/api/messages
const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-sonnet-5-5";
const BATCH = 40;
const PARALLEL = 4;

const SYSTEM = `You translate the text of Exo Crop, a farm-planning tool built on NASA satellite data, from English into Spanish for farmers.
Write natural, plain Latin-American Spanish, as a local extension technician would speak to a grower, using "usted". Keep it as short and clear as the English.
Vocabulary: corn = maíz, maize = maíz, soybean = soya, wheat = trigo, double-crop soybean = soya de segunda siembra, sorghum = sorgo, grain sorghum = sorgo de grano, cotton = algodón, rice = arroz, beans = frijol, hay/pasture = heno o pasto, cover crop = cultivo de cobertura, cereal rye = centeno, field = campo (or parcela), rotation = rotación, planting/sowing = siembra, harvest = cosecha, frost = helada, dry spell = período seco, soil moisture = humedad del suelo, extension service = servicio de extensión agrícola.
Never translate: dataset and product names (NASA POWER, SMAP, GPM IMERG, MODIS, Landsat, GRACE, GAEZ, SSURGO, USDA Cropland Data Layer, CropScape, Open-Meteo, CoCoRaHS, FAO), agency names (NASA, USDA, NRCS, NASS, FAO), place names, county names, people, "Exo Crop".
Keep every number, unit symbol (in, mm, °F, °C, %, t/ha/yr, km, m), date, arrow (→), slash and symbol exactly as written. Keep the same punctuation style and keep any leading/trailing spaces.
You get a JSON array of strings. Reply with only a JSON object {"t": [...]} holding the Spanish strings in the same order, one per input.`;

function parse() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { "dry-run": { type: "boolean" }, prune: { type: "boolean" }, help: { type: "boolean" } },
  });
  if (values.help) {
    console.log("node --env-file=.env.local scripts/translate-data.mjs [--dry-run] [--prune] [file ...]  (paths relative to data/)");
    process.exit(0);
  }
  return { dryRun: !!values["dry-run"], prune: !!values.prune, only: positionals.map((p) => p.replace(/^data\//, "")) };
}

/** Data files that hold prose: fields/*.json (incl. index.json), glossary.json, maps/*.json. */
async function dataFiles() {
  const list = async (dir) =>
    (await readdir(path.join(DATA, dir))).filter((f) => f.endsWith(".json") && !f.endsWith(".tmp")).map((f) => `${dir}/${f}`);
  return [...(await list("fields")), "glossary.json", ...(await list("maps"))];
}

/** Worth translating: has a word of two letters or more, is not a URL, an ISO date or a bare code. */
function isProse(s) {
  if (typeof s !== "string") return false;
  const t = s.trim();
  if (!/[A-Za-z]{2}/.test(t)) return false;
  if (/^https?:\/\//.test(t)) return false;
  if (/^[a-z0-9-]+$/.test(t) && !t.includes(" ") && t.length < 3) return false;
  return true;
}

/** The prose strings of one data file, in the same walk src/lib/i18n/data.ts uses to replace them. */
function collect(value, out = new Set(), { key = null, inMeta = false } = {}) {
  if (Array.isArray(value)) {
    for (const item of value) collect(item, out, { key, inMeta });
    return out;
  }
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (k === "_meta") collect(v, out, { key: null, inMeta: true });
      else if (SKIP_UNDER.has(k)) continue;
      else collect(v, out, { key: k, inMeta });
    }
    return out;
  }
  const wanted = inMeta ? META_KEYS.has(key) : KEYS.has(key) || key === null;
  if (wanted && isProse(value)) out.add(value);
  return out;
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (err) {
    if (err.code === "ENOENT") return fallback;
    throw err;
  }
}

async function writeAtomic(file, data) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`);
  await rename(tmp, file);
}

async function translateBatch(apiKey, strings) {
  for (let attempt = 1; attempt <= 3; attempt++) {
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
        signal: AbortSignal.timeout(180_000),
      });
      if (!res.ok) {
        let type = "";
        try {
          type = (await res.json()).error?.type ?? "";
        } catch {}
        throw new Error(`HTTP ${res.status} ${type}`);
      }
      const data = await res.json();
      if (data.stop_reason === "refusal") throw new Error("refusal");
      const text = (data.content ?? []).filter((b) => b.type === "text").map((b) => b.text).join("");
      const out = JSON.parse(text).t;
      if (!Array.isArray(out) || out.length !== strings.length) throw new Error(`got ${out?.length} strings for ${strings.length}`);
      return out;
    } catch (err) {
      console.warn(`  batch of ${strings.length} failed (attempt ${attempt}): ${err.message}`);
      if (attempt === 3) return null;
    }
  }
  return null;
}

async function main() {
  const { dryRun, prune, only } = parse();
  const files = only.length > 0 ? only : await dataFiles();

  // Translation memory from every companion already written.
  const memory = new Map();
  if (existsSync(OUT)) {
    for (const dir of ["", "fields", "maps"]) {
      const full = path.join(OUT, dir);
      if (!existsSync(full)) continue;
      for (const f of await readdir(full)) {
        if (!f.endsWith(".json")) continue;
        for (const [en, es] of Object.entries(await readJson(path.join(full, f), {}))) memory.set(en, es);
      }
    }
  }

  const plan = [];
  const missing = new Set();
  for (const rel of files) {
    const strings = collect(await readJson(path.join(DATA, rel), null));
    const companion = await readJson(path.join(OUT, rel), {});
    for (const s of strings) if (!(s in companion) && !memory.has(s)) missing.add(s);
    plan.push({ rel, strings, companion });
  }
  console.log(`${files.length} data files, ${missing.size} strings with no Spanish yet.`);
  if (dryRun) return;

  if (missing.size > 0) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      console.error("ANTHROPIC_API_KEY is not set. Run with: node --env-file=.env.local scripts/translate-data.mjs");
      process.exit(1);
    }
    const todo = [...missing];
    const batches = [];
    for (let i = 0; i < todo.length; i += BATCH) batches.push(todo.slice(i, i + BATCH));
    let done = 0;
    let next = 0;
    const worker = async () => {
      while (next < batches.length) {
        const batch = batches[next++];
        const out = await translateBatch(apiKey, batch);
        if (out) batch.forEach((en, i) => memory.set(en, out[i]));
        done++;
        if (done % 5 === 0 || done === batches.length) console.log(`  ${done}/${batches.length} batches`);
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
  }

  let written = 0;
  for (const { rel, strings, companion } of plan) {
    const next = prune ? {} : { ...companion };
    for (const s of strings) {
      if (s in companion) next[s] = companion[s];
      else if (memory.has(s)) next[s] = memory.get(s);
    }
    const sorted = Object.fromEntries(Object.entries(next).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
    if (JSON.stringify(sorted) !== JSON.stringify(companion) || !existsSync(path.join(OUT, rel))) {
      await writeAtomic(path.join(OUT, rel), sorted);
      written++;
    }
    const left = [...strings].filter((s) => !(s in sorted)).length;
    if (left > 0) console.warn(`  ${rel}: ${left} strings still English (re-run to retry)`);
  }
  console.log(`Wrote ${written} companion files under data/i18n/es/.`);
}

await main();
