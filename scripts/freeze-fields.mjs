#!/usr/bin/env node
// Freeze the demo fields: turn scripts/locations.json into data/fields/<id>.json.
//
// The lead runs this once, against a local dev server, after the live analysis route exists:
//
//   pnpm dev -p 3100                                  # in another terminal
//   node scripts/freeze-fields.mjs --dry-run          # print the plan, write nothing
//   node scripts/freeze-fields.mjs                    # fetch every location that has no file yet
//   node scripts/freeze-fields.mjs --overwrite union-corn,rowan-soy,iredell-wheat,choluteca
//
// For each location it calls the dev server's own route (the analysis is done on the server, from
// keyless public services, so this script holds no scientific logic and no API keys):
//
//   GET {base}/api/field-analysis?lat=&lon=&name=
//        200 { field: LoadedField, scenarios: { [scenarioKey]: { [strategyId]: StrategyScores } } }
//        404 { error: { code: "not_land" } }     400 { error: ... }
//        header x-exo-incomplete: 1  means NASA POWER was missing (the result is not frozen)
//   GET {base}/api/forecast?fieldId=<liveId>      the 16-day forecast; saved as a snapshot
//
// It then writes, all atomically (a .tmp file, then rename):
//   <out>/fields/<id>.json     the analysed field, re-labelled as a frozen demo field
//   <out>/scenarios.json       the field's scenario scores merged in; other fields' entries kept
//   <out>/forecast/<id>.json   forecast snapshot (plain { dates, vars, units, source, fetchedAt, mode })
//   <out>/fields/index.json    rebuilt from scripts/locations.json (see buildIndex)
//
// Plain Node ESM, no dependencies. Run `node scripts/freeze-fields.mjs --help` for the options.

import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { performance } from "node:perf_hooks";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOCATIONS_FILE = path.join(ROOT, "scripts", "locations.json");

const DEFAULT_BASE = "http://localhost:3100";
const MAX_IN_FLIGHT = 2;
// Nominatim (the geocoder behind the route) allows 1 request per second: start at most one request per 1.2 s.
const START_GAP_MS = 1200;
const ANALYSIS_TIMEOUT_MS = 90_000;
const FORECAST_TIMEOUT_MS = 45_000;
const RETRY_DELAY_MS = 2_000;

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
// Same shape as LIVE in src/lib/fieldId.ts: "p-34980-n80470" is 34.980, -80.470.
const LIVE_ID_PATTERN = /^p-(n?)(\d{1,5})-(n?)(\d{1,6})$/;
const SCORE_KEYS = ["water", "soil", "erosion", "nitrogen", "pests", "climateFit", "market"];

// ---------------------------------------------------------------------------
// Command line

const USAGE = `Usage: node scripts/freeze-fields.mjs [options]

  --base <url>               dev server to call (default ${DEFAULT_BASE})
  --only <id,id,...>         only these ids from scripts/locations.json
  --overwrite <id,id,...|all>  replace existing data/fields/<id>.json for these ids
                             (by default a location whose file exists is skipped)
  --out <dir>                data directory to write (default <repo>/data)
  --dry-run                  print the plan; write nothing, call nothing
  --fixture <file.json>      no network: use this field JSON as the analysis for every location,
                             with empty scenarios (for tests; needs --out pointing at a scratch copy)
  --help                     this text

Exit code 1 if any location failed. A location that came back incomplete (NASA POWER missing) is
not written; it is listed with the command to rerun it.`;

function die(message, code = 2) {
  console.error(`freeze-fields: ${message}`);
  process.exit(code);
}

function parseCommandLine() {
  let parsed;
  try {
    parsed = parseArgs({
      options: {
        base: { type: "string", default: DEFAULT_BASE },
        only: { type: "string" },
        overwrite: { type: "string" },
        out: { type: "string" },
        "dry-run": { type: "boolean", default: false },
        fixture: { type: "string" },
        help: { type: "boolean", short: "h", default: false },
      },
      allowPositionals: false,
    });
  } catch (err) {
    console.error(USAGE);
    die(err instanceof Error ? err.message : String(err));
  }
  const v = parsed.values;
  if (v.help) {
    console.log(USAGE);
    process.exit(0);
  }
  const list = (s) =>
    s === undefined
      ? null
      : s
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean);
  const overwriteList = list(v.overwrite);
  return {
    base: v.base.replace(/\/+$/, ""),
    only: list(v.only),
    overwriteAll: overwriteList?.includes("all") ?? false,
    overwrite: new Set((overwriteList ?? []).filter((x) => x !== "all")),
    outDir: path.resolve(v.out ?? path.join(ROOT, "data")),
    dryRun: v["dry-run"],
    fixture: v.fixture ?? null,
  };
}

// ---------------------------------------------------------------------------
// Small file helpers

async function readJson(file) {
  return JSON.parse(await readFile(file, "utf8"));
}

async function readJsonIfExists(file, fallback) {
  if (!existsSync(file)) return fallback;
  return readJson(file);
}

/** 2-space JSON with a trailing newline, written to a .tmp file first and then renamed into place. */
async function writeJsonAtomic(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(tmp, file);
}

const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const isNumber = (x) => typeof x === "number" && Number.isFinite(x);

/** The live field id for a point (same maths as liveFieldId in src/lib/fieldId.ts); null when out of range. */
function liveFieldId(lat, lon) {
  if (!isNumber(lat) || !isNumber(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const enc = (x) => `${x < 0 ? "n" : ""}${Math.round(Math.abs(x) * 1000)}`;
  return `p-${enc(lat)}-${enc(lon)}`;
}

// ---------------------------------------------------------------------------
// Locations

function loadLocations(raw) {
  if (!Array.isArray(raw)) die("scripts/locations.json must be a JSON array.");
  const seen = new Set();
  raw.forEach((loc, i) => {
    const where = `scripts/locations.json[${i}]${isObject(loc) && loc.id ? ` (${loc.id})` : ""}`;
    if (!isObject(loc)) die(`${where} is not an object.`);
    if (typeof loc.id !== "string" || !ID_PATTERN.test(loc.id)) die(`${where}: id must match ${ID_PATTERN}.`);
    if (seen.has(loc.id)) die(`${where}: duplicate id.`);
    seen.add(loc.id);
    for (const key of ["name", "county", "region"]) {
      if (typeof loc[key] !== "string" || !loc[key]) die(`${where}: "${key}" must be a non-empty string.`);
    }
    if (!isNumber(loc.lat) || Math.abs(loc.lat) > 90) die(`${where}: lat must be a number from -90 to 90.`);
    if (!isNumber(loc.lon) || Math.abs(loc.lon) > 180) die(`${where}: lon must be a number from -180 to 180.`);
    if (typeof loc.index !== "boolean") die(`${where}: index must be true or false.`);
  });
  return raw;
}

// ---------------------------------------------------------------------------
// Network (with the Nominatim start gap, a timeout and one retry)

class FatalError extends Error {}

const abortAll = new AbortController();
let nextStartAt = 0;

/** Wait until at most one request has started in the last START_GAP_MS. Slots are handed out in call order. */
async function startGate() {
  const now = Date.now();
  const startAt = Math.max(now, nextStartAt);
  nextStartAt = startAt + START_GAP_MS;
  if (startAt > now) await sleep(startAt - now);
}

function isConnectionRefused(err) {
  const cause = err?.cause;
  return cause?.code === "ECONNREFUSED" || (Array.isArray(cause?.errors) && cause.errors.some((e) => e?.code === "ECONNREFUSED"));
}

function describeError(err) {
  if (err?.name === "TimeoutError") return "timed out";
  if (err?.name === "AbortError") return "interrupted";
  return err?.cause?.code ? `${err.message} (${err.cause.code})` : (err?.message ?? String(err));
}

/**
 * GET a JSON endpoint. Retries once after a 5xx, a timeout or a dropped connection. Returns
 * { status, headers, body } (body is null when the response was not JSON); throws on network failure.
 */
async function getJson(url, { timeoutMs, gated }) {
  let lastError = null;
  for (let attempt = 0; attempt <= 1; attempt++) {
    if (abortAll.signal.aborted) throw new Error("interrupted");
    if (gated) await startGate();
    try {
      const res = await fetch(url, {
        headers: { accept: "application/json" },
        signal: AbortSignal.any([AbortSignal.timeout(timeoutMs), abortAll.signal]),
      });
      const text = await res.text();
      let body = null;
      try {
        body = JSON.parse(text);
      } catch {
        /* not JSON */
      }
      if (res.status >= 500 && attempt === 0) {
        lastError = new Error(`HTTP ${res.status}`);
        await sleep(RETRY_DELAY_MS);
        continue;
      }
      return { status: res.status, headers: res.headers, body };
    } catch (err) {
      if (isConnectionRefused(err)) throw new FatalError(`cannot connect to ${new URL(url).origin}: is the dev server running?`);
      if (abortAll.signal.aborted) throw err;
      lastError = err;
      if (attempt === 0) {
        await sleep(RETRY_DELAY_MS);
        continue;
      }
    }
  }
  throw lastError ?? new Error("request failed");
}

function routeError(res) {
  const e = res.body?.error;
  const text = typeof e === "string" ? e : [e?.code, e?.message].filter(Boolean).join(": ");
  return `HTTP ${res.status}${text ? ` ${text}` : ""}`;
}

// ---------------------------------------------------------------------------
// Rewriting and validating a field

/** Everything a frozen field's _meta says on top of what the live analysis returned. */
function frozenMeta(field, loc, { fixture }) {
  const old = isObject(field._meta) ? field._meta : {};
  const liveId = typeof field.id === "string" && LIVE_ID_PATTERN.test(field.id) ? field.id : liveFieldId(loc.lat, loc.lon);
  const meta = {
    ...old,
    live: false,
    frozen: true,
    frozenAt: old.fetchedAt ?? new Date().toISOString(),
    // A fixture is a copy of another field, not an analysis, so it stays marked as mock.
    mock: fixture ? true : false,
    region: loc.region,
    ...(loc.country ? { country: loc.country } : {}),
    ...(loc.countryCode ? { countryCode: loc.countryCode } : {}),
    ...(loc.admin ? { admin: loc.admin } : {}),
    liveId,
    ...(loc.evidence ? { locationEvidence: loc.evidence } : {}),
    ...(loc.evidenceUrl ? { locationEvidenceUrl: loc.evidenceUrl } : {}),
  };
  if (fixture) meta.fixture = fixture;
  return { meta, liveId };
}

// The crop words a curated name may carry ("Union County corn field"). "soy" is not one: ids say soy, names say soybean.
const NAME_CROP_WORD = /\b(corn|soybeans?|wheat|cotton|rice|sorghum|maize)\b/gi;

/** The crop a live analysis called the field after ("Corn field near Monroe" -> "corn"); null when it names none. */
function analysedCropWord(field) {
  const match = /^(.+?) field (?:near|in) /i.exec(typeof field.name === "string" ? field.name : "");
  return match ? match[1].trim().toLowerCase() : null;
}

/**
 * The field's display name. loc.name stays the name, with one exception: when the analysis read a real crop record
 * (_meta.cropHistoryAssumed is not true), its rotation names a crop, and loc.name carries a DIFFERENT single crop
 * word (a hand-written name nobody checked), that word is replaced by the analysed one. The county is never touched.
 * Returns { name, note }: note says what changed, or is null.
 */
function verifiedName(field, loc) {
  const keep = { name: loc.name, note: null };
  if (field._meta?.cropHistoryAssumed === true) return keep;
  if (!Array.isArray(field.rotation?.sequence) || field.rotation.sequence.length === 0) return keep;
  const word = analysedCropWord(field);
  if (!word) return keep;
  const found = [...loc.name.matchAll(NAME_CROP_WORD)];
  const stem = (w) => w.toLowerCase().replace(/s$/, "");
  // None: no crop to correct. Several different ones: which to replace is not clear, so the name is left as written.
  if (new Set(found.map((m) => stem(m[1]))).size !== 1) return keep;
  const old = found[0][1];
  if (stem(old) === stem(word)) return keep;
  const replacement = old[0] === old[0].toUpperCase() ? word.charAt(0).toUpperCase() + word.slice(1) : word;
  const name = loc.name.replace(NAME_CROP_WORD, replacement);
  return { name, note: `name "${loc.name}" -> "${name}" (the analysis found ${word}, not ${old.toLowerCase()})` };
}

/**
 * The analysed field, re-labelled with the location's id, name, county and point. Everything else is kept as returned.
 * The name is loc.name unless the analysed crop disagrees with its crop word (see verifiedName); then the change is
 * recorded in _meta.nameAdjusted so the index can use the same name.
 */
function rewriteField(field, loc, options) {
  const rest = { ...field };
  delete rest._meta;
  const { meta, liveId } = frozenMeta(field, loc, options);
  const { name, note } = verifiedName(field, loc);
  if (note) meta.nameAdjusted = { from: loc.name, to: name };
  return {
    field: { _meta: meta, ...rest, id: loc.id, name, county: loc.county, lat: loc.lat, lon: loc.lon },
    liveId,
    nameNote: note,
  };
}

/** Problems that stop a field being written. Empty array = valid. */
function validateField(field) {
  const problems = [];
  if (typeof field.id !== "string" || !ID_PATTERN.test(field.id)) problems.push(`id "${field.id}" does not match ${ID_PATTERN}`);
  if (!Array.isArray(field.findings) || field.findings.length !== 5) {
    problems.push(`expected 5 findings, got ${Array.isArray(field.findings) ? field.findings.length : "none"}`);
  }
  if (!Array.isArray(field.strategies) || field.strategies.length < 3) {
    problems.push(`expected 3 or more strategies, got ${Array.isArray(field.strategies) ? field.strategies.length : "none"}`);
  } else {
    const current = field.strategies.filter((s) => s?.isCurrent === true).length;
    if (current !== 1) problems.push(`expected exactly one isCurrent strategy, got ${current}`);
  }
  const days = field.planting?.days;
  if (!Array.isArray(days) || days.length !== 14) {
    problems.push(`expected 14 planting days, got ${Array.isArray(days) ? days.length : "none"}`);
  }
  // Not in the brief, but the index and the pages cannot work without it.
  if (typeof field.rotation?.label !== "string" || !field.rotation.label) problems.push("rotation.label is missing");
  if (!Array.isArray(field.cropHistory)) problems.push("cropHistory is missing");
  return problems;
}

/**
 * Check the scenarios the route returned: scenarioKey -> strategyId -> the seven scores (0-100), with
 * strategy ids that exist on the field. Returns a problem string, or null when usable.
 */
function scenarioProblem(scenarios, field) {
  if (!isObject(scenarios)) return "scenarios is not an object";
  const strategyIds = new Set(field.strategies.map((s) => s.id));
  for (const [key, perStrategy] of Object.entries(scenarios)) {
    if (!isObject(perStrategy) || Object.keys(perStrategy).length === 0) return `scenario ${key} has no strategies`;
    for (const [strategyId, scores] of Object.entries(perStrategy)) {
      if (!strategyIds.has(strategyId)) return `scenario ${key} names strategy "${strategyId}", which the field does not have`;
      if (!isObject(scores) || !SCORE_KEYS.every((k) => isNumber(scores[k]) && scores[k] >= 0 && scores[k] <= 100)) {
        return `scenario ${key}/${strategyId} does not have the seven scores as numbers from 0 to 100`;
      }
    }
  }
  return null;
}

/** A forecast snapshot in the plain form src/app/api/forecast/route.ts readSnapshot accepts, or null when the response is not usable. */
function forecastSnapshot(body, loc, liveId) {
  if (!isObject(body) || body.mode !== "live") return null;
  if (!Array.isArray(body.dates) || body.dates.length === 0 || !isObject(body.vars)) return null;
  for (const values of Object.values(body.vars)) {
    if (!Array.isArray(values) || values.length !== body.dates.length) return null;
  }
  return {
    fieldId: loc.id,
    liveId,
    mode: "snapshot",
    fetchedAt: typeof body.fetchedAt === "string" ? body.fetchedAt : new Date().toISOString(),
    source: body.source,
    lat: isNumber(body.lat) ? body.lat : loc.lat,
    lon: isNumber(body.lon) ? body.lon : loc.lon,
    timezone: typeof body.timezone === "string" ? body.timezone : null,
    dates: body.dates,
    vars: body.vars,
    units: isObject(body.units) ? body.units : {},
  };
}

// ---------------------------------------------------------------------------
// The index and the scenarios file

function lastCrop(cropHistory) {
  if (!Array.isArray(cropHistory)) return undefined;
  let best;
  for (const entry of cropHistory) {
    if (isObject(entry) && typeof entry.crop === "string" && isNumber(entry.year) && (!best || entry.year >= best.year)) best = entry;
  }
  return best?.crop;
}

/**
 * data/fields/index.json: [existing entries for ids not in locations.json (kept as they are), then every
 * location with index true whose field file exists, in locations.json order]. Keys in a fixed order: the
 * original six first, then the optional ones.
 */
async function buildIndex(outDir, locations) {
  const existing = await readJsonIfExists(path.join(outDir, "fields", "index.json"), []);
  const known = new Set(locations.map((l) => l.id));
  const items = Array.isArray(existing) ? existing.filter((e) => isObject(e) && !known.has(e.id)) : [];
  for (const loc of locations) {
    if (!loc.index) continue;
    const file = path.join(outDir, "fields", `${loc.id}.json`);
    if (!existsSync(file)) continue;
    const field = await readJson(file);
    // The name the file was written with: loc.name, or the crop-corrected one when it was made from this loc.name.
    const adjusted = field._meta?.nameAdjusted;
    const name = isObject(adjusted) && adjusted.from === loc.name && typeof adjusted.to === "string" ? adjusted.to : loc.name;
    const item = {
      id: loc.id,
      name,
      county: loc.county,
      lat: loc.lat,
      lon: loc.lon,
      rotationLabel: field.rotation?.label ?? "",
    };
    if (isNumber(field.acres)) item.acres = field.acres;
    item.region = loc.region;
    if (loc.country) item.country = loc.country;
    if (loc.admin) item.admin = loc.admin;
    const currentCrop = loc.currentCrop ?? lastCrop(field.cropHistory);
    if (currentCrop) item.currentCrop = currentCrop;
    items.push(item);
  }
  return items;
}

/**
 * Keeps scenarios.json in memory so each field's entries can be merged in as it finishes. Key order is
 * stable: scenario keys keep their order; inside one, the fields that were already in the file keep their
 * place and new ones follow in locations.json order (so the result does not depend on which request finished first).
 */
class ScenarioStore {
  constructor(file, original, locations) {
    this.file = file;
    this.doc = original;
    this.originalOrder = Object.fromEntries(Object.entries(original).map(([key, perField]) => [key, Object.keys(perField)]));
    this.locationRank = new Map(locations.map((l, i) => [l.id, i]));
    this.dirty = false;
  }

  /** Replace this field's entries with `scenarios` (scenarioKey -> strategyId -> scores). Entries of other fields are untouched. */
  set(fieldId, scenarios) {
    this.dirty = true;
    for (const [key, perStrategy] of Object.entries(scenarios)) {
      this.doc[key] ??= {};
      this.doc[key][fieldId] = perStrategy;
    }
    // Entries from an earlier run for strategy ids this field may no longer have: drop them.
    for (const [key, perField] of Object.entries(this.doc)) {
      if (!(key in scenarios) && fieldId in perField) delete perField[fieldId];
    }
  }

  ordered() {
    const rank = (key, id) => {
      const at = (this.originalOrder[key] ?? []).indexOf(id);
      return at >= 0 ? at : 1e6 + (this.locationRank.get(id) ?? 1e5);
    };
    const out = {};
    for (const [key, perField] of Object.entries(this.doc)) {
      const ids = Object.keys(perField).sort((a, b) => rank(key, a) - rank(key, b) || a.localeCompare(b));
      out[key] = Object.fromEntries(ids.map((id) => [id, perField[id]]));
    }
    return out;
  }

  /** Write scenarios.json, unless nothing was merged (then the file is left exactly as it was). */
  async write() {
    if (this.dirty) await writeJsonAtomic(this.file, this.ordered());
  }
}

// ---------------------------------------------------------------------------
// Output

function formatTable(rows, columns) {
  const cell = (row, col) => String(row[col.key] ?? "");
  const widths = columns.map((col) => Math.max(col.label.length, ...rows.map((r) => cell(r, col).length)));
  const line = (get) => columns.map((col, i) => (col.right ? get(col).padStart(widths[i]) : get(col).padEnd(widths[i]))).join("  ").trimEnd();
  return [line((c) => c.label), line((c) => "-".repeat(widths[columns.indexOf(c)])), ...rows.map((r) => line((c) => cell(r, c)))].join("\n");
}

/** A path relative to where the command was run, or absolute when it is somewhere else. */
function displayPath(p) {
  const rel = path.relative(process.cwd(), p);
  return rel === "" ? "." : rel.startsWith("..") ? p : rel;
}

function secondsText(ms) {
  return (ms / 1000).toFixed(1);
}

// ---------------------------------------------------------------------------
// Main

async function main() {
  const args = parseCommandLine();
  const locations = loadLocations(await readJson(LOCATIONS_FILE));
  const byId = new Map(locations.map((l) => [l.id, l]));

  for (const [flag, ids] of [["--only", args.only ?? []], ["--overwrite", [...args.overwrite]]]) {
    const unknown = ids.filter((id) => !byId.has(id));
    if (unknown.length > 0) die(`${flag}: not in scripts/locations.json: ${unknown.join(", ")}`);
  }

  let fixtureField = null;
  if (args.fixture) {
    const fixturePath = [path.resolve(args.fixture), path.resolve(ROOT, args.fixture)].find((p) => existsSync(p));
    if (!fixturePath) die(`--fixture: no such file: ${args.fixture}`);
    fixtureField = await readJson(fixturePath);
    if (!isObject(fixtureField)) die("--fixture: the file must hold one field object.");
    args.fixture = path.relative(ROOT, fixturePath);
    if (!args.dryRun && args.outDir === path.join(ROOT, "data")) {
      die("--fixture copies one field to every location, so it is not allowed to write the real data/ directory. Point --out at a scratch copy of data/.");
    }
  }

  const selected = args.only ? args.only.map((id) => byId.get(id)) : locations;
  const fieldFile = (id) => path.join(args.outDir, "fields", `${id}.json`);
  const plan = selected.map((loc) => {
    const exists = existsSync(fieldFile(loc.id));
    const overwrite = args.overwriteAll || args.overwrite.has(loc.id);
    if (exists && !overwrite) return { loc, action: "skip", why: "file exists; kept (use --overwrite to redo it)" };
    if (exists) return { loc, action: "overwrite", why: "file exists; replaced" };
    return { loc, action: "fetch", why: "no file yet" };
  });
  const todo = plan.filter((p) => p.action !== "skip");

  console.error(
    `freeze-fields: ${selected.length} location(s), ${todo.length} to ${args.fixture ? "copy from the fixture" : "fetch"}, ${plan.length - todo.length} skipped. ` +
      `out=${displayPath(args.outDir)}${args.fixture ? ` FIXTURE=${args.fixture} (not real analyses)` : ` base=${args.base}`}`,
  );

  if (args.dryRun) {
    const rows = plan.map((p) => ({ id: p.loc.id, action: p.action, index: p.loc.index ? "yes" : "no", region: p.loc.region, lat: p.loc.lat, lon: p.loc.lon, why: p.why }));
    console.log(
      formatTable(rows, [
        { key: "id", label: "id" },
        { key: "action", label: "action" },
        { key: "index", label: "index" },
        { key: "region", label: "region" },
        { key: "lat", label: "lat", right: true },
        { key: "lon", label: "lon", right: true },
        { key: "why", label: "why" },
      ]),
    );
    const live = todo.length;
    console.log(
      `\nDry run: nothing was called and nothing was written. ${live} would be ${args.fixture ? "copied from the fixture" : "fetched"}` +
        (args.fixture ? "." : `, at least ${Math.ceil((live * START_GAP_MS) / 1000)} s because of the Nominatim start gap (usually a few minutes in all).`),
    );
    return 0;
  }

  const scenarioStore = new ScenarioStore(
    path.join(args.outDir, "scenarios.json"),
    await readJsonIfExists(path.join(args.outDir, "scenarios.json"), {}),
    locations,
  );

  // Writes to scenarios.json and index.json go one at a time, so two finishing requests never interleave them.
  let writeChain = Promise.resolve();
  const serial = (fn) => {
    const run = writeChain.then(fn);
    writeChain = run.catch(() => {});
    return run;
  };
  const flushIndex = () => serial(async () => writeJsonAtomic(path.join(args.outDir, "fields", "index.json"), await buildIndex(args.outDir, locations)));

  const results = new Map(); // id -> { status, seconds, sources, notes[] }
  const queue = [...todo];
  let started = 0;
  let fatal = null;

  process.on("SIGINT", () => {
    console.error("\nfreeze-fields: interrupted; finishing the files already written.");
    abortAll.abort();
  });

  async function processLocation(loc, action) {
    const t0 = performance.now();
    const result = { status: "failed", seconds: 0, sources: [], notes: [] };
    results.set(loc.id, result);
    const n = ++started;
    console.error(`[${n}/${todo.length}] ${args.fixture ? "copying" : "analysing"} ${loc.id} (${loc.lat}, ${loc.lon})${action === "overwrite" ? " [overwrite]" : ""}`);
    try {
      let field;
      let scenarios;
      if (fixtureField) {
        field = structuredClone(fixtureField);
        scenarios = {};
      } else {
        const params = new URLSearchParams({ lat: String(loc.lat), lon: String(loc.lon), name: loc.name });
        // Our own route, which reads NASA POWER, Open-Meteo/Copernicus DEM, USDA SSURGO and CDL/CSB server side.
        const res = await getJson(`${args.base}/api/field-analysis?${params}`, { timeoutMs: ANALYSIS_TIMEOUT_MS, gated: true });
        if (res.status !== 200 || !isObject(res.body) || !isObject(res.body.field)) {
          result.notes.push(res.status === 200 ? "HTTP 200 but no field in the body" : routeError(res));
          return;
        }
        field = res.body.field;
        scenarios = res.body.scenarios ?? {};
        result.sources = Array.isArray(field._meta?.sourcesUnavailable) ? field._meta.sourcesUnavailable : [];
        if (res.headers.get("x-exo-incomplete") === "1") {
          result.status = "incomplete";
          result.notes.push("NASA POWER was missing (x-exo-incomplete: 1); not written. Rerun this id.");
          return;
        }
      }

      const { field: frozen, liveId, nameNote } = rewriteField(field, loc, { fixture: args.fixture });
      if (nameNote) result.notes.push(nameNote);
      const problems = validateField(frozen);
      if (problems.length > 0) {
        result.notes.push(`not written, invalid: ${problems.join("; ")}`);
        return;
      }
      if (!fixtureField && frozen._meta.sourcesUnavailable) result.sources = frozen._meta.sourcesUnavailable;

      await writeJsonAtomic(fieldFile(loc.id), frozen);

      // Scenarios. In fixture mode there are none, and the field's old entries are left alone.
      if (!fixtureField) {
        const problem = scenarioProblem(scenarios, frozen);
        if (problem) {
          result.notes.push(`scenarios not merged (${problem})`);
        } else if (Object.keys(scenarios).length === 0) {
          result.notes.push("the route returned no scenarios; scenarios.json has no entries for this field");
          await serial(async () => {
            scenarioStore.set(loc.id, {});
            await scenarioStore.write();
          });
        } else {
          const base = scenarios["t+0_r+0"];
          const differs = base && frozen.strategies.some((st) => base[st.id] && SCORE_KEYS.some((k) => base[st.id][k] !== st.scores?.[k]));
          if (differs) result.notes.push("scenario t+0_r+0 differs from the field's own scores (kept as returned)");
          await serial(async () => {
            scenarioStore.set(loc.id, scenarios);
            await scenarioStore.write();
          });
        }
      }

      // Forecast snapshot (secondary: a failure here is a note, not a failure of the field).
      if (!fixtureField) {
        try {
          // Our own route, which reads the Open-Meteo forecast API (https://open-meteo.com/en/docs).
          const fc = await getJson(`${args.base}/api/forecast?${new URLSearchParams({ fieldId: liveId })}`, { timeoutMs: FORECAST_TIMEOUT_MS, gated: false });
          const snapshot = fc.status === 200 ? forecastSnapshot(fc.body, loc, liveId) : null;
          if (snapshot) await writeJsonAtomic(path.join(args.outDir, "forecast", `${loc.id}.json`), snapshot);
          else result.notes.push(fc.status === 200 ? `forecast not saved (mode ${fc.body?.mode ?? "unknown"}, not live)` : `forecast not saved (${routeError(fc)})`);
        } catch (err) {
          if (err instanceof FatalError) throw err;
          result.notes.push(`forecast not saved (${describeError(err)})`);
        }
      }

      await flushIndex();
      result.status = "written";
    } catch (err) {
      if (err instanceof FatalError) {
        fatal = err.message;
        abortAll.abort();
      }
      result.notes.push(describeError(err));
    } finally {
      result.seconds = performance.now() - t0;
      console.error(`    ${loc.id}: ${result.status} in ${secondsText(result.seconds)} s${result.notes.length ? ` (${result.notes.join("; ")})` : ""}`);
    }
  }

  async function worker() {
    for (;;) {
      const next = queue.shift();
      if (!next) return;
      if (abortAll.signal.aborted) {
        results.set(next.loc.id, { status: "failed", seconds: 0, sources: [], notes: [fatal ? "not attempted: server unreachable" : "not attempted: interrupted"] });
        continue;
      }
      await processLocation(next.loc, next.action);
    }
  }

  await Promise.all(Array.from({ length: Math.min(fixtureField ? 1 : MAX_IN_FLIGHT, Math.max(todo.length, 1)) }, worker));

  // The index and scenarios are rebuilt at the end as well, so skipped locations pick up the new index keys.
  await flushIndex();
  await scenarioStore.write();

  // Summary table
  const rows = plan.map((p) => {
    const r = results.get(p.loc.id);
    return {
      id: p.loc.id,
      status: r ? r.status : "skipped",
      seconds: r ? secondsText(r.seconds) : "-",
      sources: r && r.sources.length > 0 ? r.sources.join(", ") : r?.status === "written" ? "none" : "-",
      notes: r ? r.notes.join("; ") : p.why,
    };
  });
  console.log(
    `\n${formatTable(rows, [
      { key: "id", label: "id" },
      { key: "status", label: "status" },
      { key: "seconds", label: "seconds", right: true },
      { key: "sources", label: "sourcesUnavailable" },
      { key: "notes", label: "notes" },
    ])}`,
  );

  const count = (s) => rows.filter((r) => r.status === s).length;
  const incomplete = rows.filter((r) => r.status === "incomplete").map((r) => r.id);
  const failed = rows.filter((r) => r.status === "failed").map((r) => r.id);
  console.log(`\nwritten ${count("written")}, skipped ${count("skipped")}, incomplete ${incomplete.length}, failed ${failed.length}`);
  if (fatal) console.log(`\nStopped early: ${fatal}`);
  if (incomplete.length > 0) {
    console.log(`\nRERUN NEEDED: NASA POWER was missing for ${incomplete.join(", ")}. Wait a minute, then:\n  node scripts/freeze-fields.mjs --only ${incomplete.join(",")} --overwrite ${incomplete.join(",")}`);
  }
  if (failed.length > 0) {
    console.log(`\nFailed: ${failed.join(", ")}. Fix the cause, then:\n  node scripts/freeze-fields.mjs --only ${failed.join(",")} --overwrite ${failed.join(",")}`);
  }
  return failed.length > 0 ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
