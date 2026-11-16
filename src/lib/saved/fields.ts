// Saved fields: one row per field a signed-in grower keeps (table public.saved_fields). Every call
// checks its input first, needs a signed-in grower, filters on user_id as well as the table's row
// rules, checks each row it gets back, and always ends in a Result (errors become a reason).

import { parseLiveFieldId } from "@/lib/fieldId";
import { fail, failFrom, ok, requireUser } from "./client";
import type { Result, SavedField } from "./index";
import { cleanLat, cleanLon, cleanName, isSavedFieldId, toSavedField } from "./validate";

const COLUMNS = "id, field_id, name, lat, lon, created_at";

const toFields = (data: unknown): SavedField[] =>
  Array.isArray(data) ? data.map(toSavedField).filter((f): f is SavedField => f !== null) : [];

/** Every field the grower has saved, newest first (at most 200). */
export async function listSavedFields(): Promise<Result<SavedField[]>> {
  const ready = await requireUser();
  if (!ready.ok) return ready;
  const { client, userId } = ready.data;
  try {
    const { data, error } = await client
      .from("saved_fields")
      .select(COLUMNS)
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) return failFrom(error);
    return ok(toFields(data));
  } catch (error) {
    return failFrom(error);
  }
}

/** Whether this field is in the grower's saved list. */
export async function isFieldSaved(fieldId: string): Promise<Result<boolean>> {
  if (!isSavedFieldId(fieldId)) return fail("invalid");
  const ready = await requireUser();
  if (!ready.ok) return ready;
  const { client, userId } = ready.data;
  try {
    const { data, error } = await client
      .from("saved_fields")
      .select("field_id")
      .eq("user_id", userId)
      .eq("field_id", fieldId)
      .maybeSingle();
    if (error) return failFrom(error);
    return ok(data !== null);
  } catch (error) {
    return failFrom(error);
  }
}

/**
 * Save a field, or update it when it is already saved. Only the values given are written, so saving
 * again without a name keeps the name the grower chose. A live field's place comes only from its id
 * (a given lat or lon is ignored); a frozen field's place is optional, but a latitude needs its
 * longitude and the other way round.
 */
export async function saveField(input: {
  fieldId: string;
  name?: string | null;
  lat?: number | null;
  lon?: number | null;
}): Promise<Result<SavedField>> {
  if (!isSavedFieldId(input.fieldId)) return fail("invalid");
  const fieldId = input.fieldId;
  const givenLat = cleanLat(input.lat);
  const givenLon = cleanLon(input.lon);
  // A place that was given but is not a real latitude or longitude is a mistake, not "no place".
  if ((input.lat != null && givenLat === null) || (input.lon != null && givenLon === null)) return fail("invalid");

  const point = parseLiveFieldId(fieldId);
  let lat: number | null;
  let lon: number | null;
  if (point) {
    lat = point.lat;
    lon = point.lon;
  } else {
    if ((givenLat === null) !== (givenLon === null)) return fail("invalid");
    lat = givenLat;
    lon = givenLon;
  }

  const ready = await requireUser();
  if (!ready.ok) return ready;
  const { client, userId } = ready.data;

  const name = cleanName(input.name);
  const row: Record<string, unknown> = { user_id: userId, field_id: fieldId };
  if (name !== null) row.name = name;
  if (lat !== null) row.lat = lat;
  if (lon !== null) row.lon = lon;

  try {
    const { data, error } = await client
      .from("saved_fields")
      .upsert(row, { onConflict: "user_id,field_id" })
      .select(COLUMNS)
      .single();
    if (error) return failFrom(error);
    const saved = toSavedField(data);
    return saved ? ok(saved) : fail("failed");
  } catch (error) {
    return failFrom(error);
  }
}

/** Give a saved field a new name. */
export async function renameField(fieldId: string, name: string): Promise<Result<SavedField>> {
  if (!isSavedFieldId(fieldId)) return fail("invalid");
  const clean = cleanName(name);
  if (clean === null) return fail("invalid", "Give your field a name.");
  const ready = await requireUser();
  if (!ready.ok) return ready;
  const { client, userId } = ready.data;
  try {
    const { data, error } = await client
      .from("saved_fields")
      .update({ name: clean })
      .eq("user_id", userId)
      .eq("field_id", fieldId)
      .select(COLUMNS)
      .maybeSingle();
    if (error) return failFrom(error);
    if (data === null) return fail("not-found");
    const saved = toSavedField(data);
    return saved ? ok(saved) : fail("failed");
  } catch (error) {
    return failFrom(error);
  }
}

/**
 * Remove a saved field and the setup kept for it, so a removed field leaves nothing behind. The field
 * goes first: if the second delete fails, only an orphan setup is left, which shows nothing on My
 * fields and comes back harmlessly if the field is saved again.
 */
export async function removeField(fieldId: string): Promise<Result<null>> {
  if (!isSavedFieldId(fieldId)) return fail("invalid");
  const ready = await requireUser();
  if (!ready.ok) return ready;
  const { client, userId } = ready.data;
  try {
    const fields = await client.from("saved_fields").delete().eq("user_id", userId).eq("field_id", fieldId);
    if (fields.error) return failFrom(fields.error);
    const configs = await client.from("field_configs").delete().eq("user_id", userId).eq("field_id", fieldId);
    if (configs.error) return failFrom(configs.error);
    return ok(null);
  } catch (error) {
    return failFrom(error);
  }
}

/** Delete every saved field and setup of the signed-in grower. The account itself stays. Fields go first, as in removeField. */
export async function deleteAllMyData(): Promise<Result<null>> {
  const ready = await requireUser();
  if (!ready.ok) return ready;
  const { client, userId } = ready.data;
  try {
    const fields = await client.from("saved_fields").delete().eq("user_id", userId);
    if (fields.error) return failFrom(fields.error);
    const configs = await client.from("field_configs").delete().eq("user_id", userId);
    if (configs.error) return failFrom(configs.error);
    return ok(null);
  } catch (error) {
    return failFrom(error);
  }
}
