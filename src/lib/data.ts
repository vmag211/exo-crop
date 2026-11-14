// Typed server-side loaders for the frozen JSON in the repo data/ directory (offline demo path).
// Server-only: uses node:fs, so import it only from Server Components, route handlers or
// generateStaticParams. The "server-only" package is not installed, so there is no
// `import "server-only"` guard here; add it if the lead approves the dependency.
//
// Missing file  -> null (the caller decides: notFound(), empty state, ...).
// Invalid JSON  -> throws DataFileError naming the file.

import { readFile } from "node:fs/promises";
import path from "node:path";

import type { Field, FieldIndex, Glossary, MapLayer, MapLayerId, Scenarios } from "@/lib/types";
import { MAP_LAYERS } from "@/lib/types";

/** Repo data/ directory. Next runs with cwd = project root for dev, build and `next start`. */
export const DATA_DIR = path.join(process.cwd(), "data");

export class DataFileError extends Error {
  constructor(
    public readonly file: string,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(`data/${file}: ${message}`, options);
    this.name = "DataFileError";
  }
}

// Field ids are slugs like "union-corn"; reject anything else so ids can't escape data/.
const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

async function readJson<T>(relpath: string): Promise<T | null> {
  const full = path.join(DATA_DIR, relpath);
  let text: string;
  try {
    text = await readFile(full, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw new DataFileError(relpath, "could not be read", { cause: err });
  }
  try {
    return JSON.parse(text) as T;
  } catch (err) {
    throw new DataFileError(relpath, "is not valid JSON", { cause: err });
  }
}

/** Throwing variant for callers that treat a missing file as a build error. */
export async function requireData<T>(loader: () => Promise<T | null>, what: string): Promise<T> {
  const value = await loader();
  if (value === null) {
    throw new Error(`Missing data file for ${what}. Run the pipeline or add mock JSON under data/.`);
  }
  return value;
}

/** data/fields/index.json */
export function getFieldIndex(): Promise<FieldIndex | null> {
  return readJson<FieldIndex>("fields/index.json");
}

/** data/fields/<id>.json; null for an unknown or unsafe id. */
export async function getField(id: string): Promise<Field | null> {
  if (!SAFE_ID.test(id)) return null;
  return readJson<Field>(`fields/${id}.json`);
}

/** data/glossary.json */
export function getGlossary(): Promise<Glossary | null> {
  return readJson<Glossary>("glossary.json");
}

export function isMapLayerId(layer: string): layer is MapLayerId {
  return (MAP_LAYERS as readonly string[]).includes(layer);
}

/** data/maps/<layer>.json; null for an unknown layer. */
export async function getMapLayer(layer: MapLayerId | string): Promise<MapLayer | null> {
  if (!isMapLayerId(layer)) return null;
  return readJson<MapLayer>(`maps/${layer}.json`);
}

/** data/scenarios.json */
export function getScenarios(): Promise<Scenarios | null> {
  return readJson<Scenarios>("scenarios.json");
}
