// Saved setups: the Compare setup and the planting crop kept for one field (table
// public.field_configs, one row per grower and field). Same rules as fields.ts: check input, need a
// signed-in grower, filter on user_id, check every row that comes back, and end in a Result.

import { fail, failFrom, ok, requireUser } from "./client";
import type { FieldConfig, Result, SavedCompare } from "./index";
import { cleanPlantCrop, isSavedFieldId, parseSavedCompare, toFieldConfig } from "./validate";

const COLUMNS = "field_id, compare, plant_crop, updated_at";

/** Every saved setup of the grower, most recently changed first (at most 200). */
export async function listFieldConfigs(): Promise<Result<FieldConfig[]>> {
  const ready = await requireUser();
  if (!ready.ok) return ready;
  const { client, userId } = ready.data;
  try {
    const { data, error } = await client
      .from("field_configs")
      .select(COLUMNS)
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(200);
    if (error) return failFrom(error);
    const rows: unknown[] = Array.isArray(data) ? data : [];
    return ok(rows.map(toFieldConfig).filter((c): c is FieldConfig => c !== null));
  } catch (error) {
    return failFrom(error);
  }
}

/** The setup kept for one field, or null when there is none (or the stored row is not usable). */
export async function getFieldConfig(fieldId: string): Promise<Result<FieldConfig | null>> {
  if (!isSavedFieldId(fieldId)) return fail("invalid");
  const ready = await requireUser();
  if (!ready.ok) return ready;
  const { client, userId } = ready.data;
  try {
    const { data, error } = await client
      .from("field_configs")
      .select(COLUMNS)
      .eq("user_id", userId)
      .eq("field_id", fieldId)
      .maybeSingle();
    if (error) return failFrom(error);
    return ok(data === null ? null : toFieldConfig(data));
  } catch (error) {
    return failFrom(error);
  }
}

/**
 * Keep a setup for a field. Only the keys in `patch` are written: a compare-only save leaves the
 * planting crop alone and the other way round. A null clears that one value.
 */
export async function saveFieldConfig(
  fieldId: string,
  patch: { compare?: SavedCompare | null; plantCrop?: string | null },
): Promise<Result<FieldConfig>> {
  if (!isSavedFieldId(fieldId) || typeof patch !== "object" || patch === null) return fail("invalid");

  const changes: Record<string, unknown> = {};
  if (patch.compare !== undefined) {
    const compare = patch.compare === null ? null : parseSavedCompare(patch.compare);
    if (patch.compare !== null && compare === null) return fail("invalid");
    changes.compare = compare;
  }
  if (patch.plantCrop !== undefined) {
    const plantCrop = patch.plantCrop === null ? null : cleanPlantCrop(patch.plantCrop);
    if (patch.plantCrop !== null && plantCrop === null) return fail("invalid");
    changes.plant_crop = plantCrop;
  }
  if (Object.keys(changes).length === 0) return fail("invalid");

  const ready = await requireUser();
  if (!ready.ok) return ready;
  const { client, userId } = ready.data;
  try {
    // The table's trigger stamps updated_at, so it is never sent.
    const { data, error } = await client
      .from("field_configs")
      .upsert({ user_id: userId, field_id: fieldId, ...changes }, { onConflict: "user_id,field_id" })
      .select(COLUMNS)
      .single();
    if (error) return failFrom(error);
    const saved = toFieldConfig(data);
    return saved ? ok(saved) : fail("failed");
  } catch (error) {
    return failFrom(error);
  }
}
