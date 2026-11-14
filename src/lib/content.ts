// Cached, server-only wrappers around the data/ loaders in src/lib/data.ts.
// With Cache Components on, file reads must sit behind "use cache" to be part of the static shell,
// so pages import from here rather than from data.ts directly. The data is frozen JSON: it only
// changes when the pipeline rewrites data/, which means a rebuild (or a dev-server restart).

import { cacheLife } from "next/cache";

import { getField, getFieldIndex, getGlossary, getMapLayer, getScenarios } from "@/lib/data";
import type { Field, FieldIndex, Glossary, MapLayer, MapLayerId, StrategyScores } from "@/lib/types";
import { MAP_LAYERS } from "@/lib/types";

/** Field file plus the optional `_meta` block the pipeline and mock generator write. */
export type FieldMeta = { mock?: boolean; note?: string; coarse?: boolean; cropHistoryNote?: string };
export type LoadedField = Field & { _meta?: FieldMeta };

export async function loadFieldIndex(): Promise<FieldIndex> {
  "use cache";
  cacheLife("max");
  return (await getFieldIndex()) ?? [];
}

export async function loadField(id: string): Promise<LoadedField | null> {
  "use cache";
  cacheLife("max");
  return getField(id);
}

export async function loadGlossary(): Promise<Glossary> {
  "use cache";
  cacheLife("max");
  return (await getGlossary()) ?? {};
}

export type LoadedMapLayer = MapLayer & { title?: string; unit?: string };

/** All four map layers; a missing file is simply absent from the record. */
export async function loadMapLayers(): Promise<Partial<Record<MapLayerId, LoadedMapLayer>>> {
  "use cache";
  cacheLife("max");
  const entries = await Promise.all(MAP_LAYERS.map(async (id) => [id, await getMapLayer(id)] as const));
  const out: Partial<Record<MapLayerId, LoadedMapLayer>> = {};
  for (const [id, layer] of entries) if (layer) out[id] = layer;
  return out;
}

/** One field's slice of data/scenarios.json: scenarioKey -> strategyId -> scores. */
export type FieldScenarios = Record<string, Record<string, StrategyScores>>;

export async function loadFieldScenarios(fieldId: string): Promise<FieldScenarios> {
  "use cache";
  cacheLife("max");
  const all = (await getScenarios()) ?? {};
  const out: FieldScenarios = {};
  for (const [key, byField] of Object.entries(all)) {
    if (byField[fieldId]) out[key] = byField[fieldId];
  }
  return out;
}
