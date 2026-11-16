// Validation for saved fields and setups. Pure: no I/O, no Supabase, no React. Everything read from
// or written to the database goes through these checks, because a row (or a saved setup) can hold
// anything: the table only guards its own shape, and nothing here trusts what comes back.

import type { Choices } from "@/components/compare/compareState";
import { SCENARIOS } from "@/components/shared/scenarios";
import { isLiveFieldId, parseLiveFieldId } from "@/lib/fieldId";
import { DEFAULT_PRIORITIES } from "@/lib/ranking";
import type { LimitKey, PriorityKey } from "@/lib/types";
import type { FieldConfig, SavedCompare, SavedField } from "./index";

// Same pattern as the check constraint on field_id (frozen slugs and live ids both fit it).
const FIELD_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const NAME_MAX = 80;
const CROP_MAX = 40;
const CROP = /^[\p{L}\p{N}][\p{L}\p{N} '()\-]*$/u;
const MAX_WEIGHT = 5;

const PRIORITY_KEYS = ["water", "soil", "erosion", "nitrogen", "forage", "income"] as const satisfies readonly PriorityKey[];
const LIMIT_KEYS = ["irrigation", "noTill", "livestock", "specialtyMarket"] as const satisfies readonly LimitKey[];
const SCENARIO_KEYS: ReadonlySet<string> = new Set(SCENARIOS.map((s) => s.key));

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** A frozen slug ("union-corn") or a live id whose point is real ("p-34980-n80470"). */
export function isSavedFieldId(v: unknown): v is string {
  if (typeof v !== "string" || !FIELD_ID.test(v)) return false;
  return !isLiveFieldId(v) || parseLiveFieldId(v) !== null;
}

/** A tidy field name: no control characters, single spaces, at most 80 characters. Null when nothing is left. */
export function cleanName(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const tidy = v.replace(/[\p{Cc}\p{Cs}]/gu, " ").replace(/\s+/g, " ").trim();
  const cut = Array.from(tidy).slice(0, NAME_MAX).join("").trim();
  return cut === "" ? null : cut;
}

function cleanDegrees(v: unknown, limit: number): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  const rounded = Math.round(v * 1e6) / 1e6;
  if (Math.abs(rounded) > limit) return null;
  return rounded === 0 ? 0 : rounded;
}

/** A latitude from -90 to 90, to 6 decimals; null for anything else. */
export const cleanLat = (v: unknown): number | null => cleanDegrees(v, 90);

/** A longitude from -180 to 180, to 6 decimals; null for anything else. */
export const cleanLon = (v: unknown): number | null => cleanDegrees(v, 180);

/** The planting crop to remember: 1 to 40 letters, digits, spaces, apostrophes, brackets or hyphens. */
export function cleanPlantCrop(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const crop = v.trim();
  if (crop === "" || Array.from(crop).length > CROP_MAX || !CROP.test(crop)) return null;
  return crop;
}

/**
 * A saved Compare setup from a database value (an object, not a JSON string). Null unless it has a
 * `weights` and/or `limits` object. Weights are whole numbers from 0 to 5, limits are true or false,
 * anything missing or odd falls back to the default, unknown keys are dropped, and the scenario must
 * be one the app knows. Returns fresh objects.
 */
export function parseSavedCompare(v: unknown): SavedCompare | null {
  if (!isRecord(v)) return null;
  const { weights: rawWeights, limits: rawLimits } = v;
  if (!isRecord(rawWeights) && !isRecord(rawLimits)) return null;

  const weights = {} as Choices["weights"];
  for (const key of PRIORITY_KEYS) {
    const w = isRecord(rawWeights) ? rawWeights[key] : undefined;
    weights[key] =
      typeof w === "number" && Number.isFinite(w) ? Math.min(MAX_WEIGHT, Math.max(0, Math.round(w))) : DEFAULT_PRIORITIES[key];
  }

  const limits = {} as Choices["limits"];
  for (const key of LIMIT_KEYS) {
    const on = isRecord(rawLimits) ? rawLimits[key] : undefined;
    limits[key] = typeof on === "boolean" ? on : DEFAULT_PRIORITIES.limits[key];
  }

  const scenario = typeof v.scenario === "string" && SCENARIO_KEYS.has(v.scenario) ? v.scenario : null;
  return { weights, limits, scenario };
}

/** A saved_fields row as the app uses it; null when the row is not usable. */
export function toSavedField(row: unknown): SavedField | null {
  if (!isRecord(row)) return null;
  const { id, field_id: fieldId, created_at: createdAt } = row;
  if (typeof id !== "string" || id === "" || !isSavedFieldId(fieldId) || typeof createdAt !== "string") return null;
  return { id, fieldId, name: cleanName(row.name), lat: cleanLat(row.lat), lon: cleanLon(row.lon), createdAt };
}

/** A field_configs row as the app uses it; null when the row is not usable. */
export function toFieldConfig(row: unknown): FieldConfig | null {
  if (!isRecord(row)) return null;
  const { field_id: fieldId, updated_at: updatedAt } = row;
  if (!isSavedFieldId(fieldId) || typeof updatedAt !== "string") return null;
  return { fieldId, compare: parseSavedCompare(row.compare), plantCrop: cleanPlantCrop(row.plant_crop), updatedAt };
}
