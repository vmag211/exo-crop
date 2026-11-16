// My fields: the words and small decisions behind a saved field's card. Pure (no React, no network), so
// the page's pieces stay simple. Everything takes `t` and the locale, so Spanish reads like English does.

import { BALANCED_WEIGHT, CHIPS, LIMITS, chipLabel, limitShort } from "@/components/compare/compareState";
import { cropLabel } from "@/components/shared/crops";
import { formatCoordinates } from "@/components/shared/format";
import { scenarioFromParam, scenarioText } from "@/components/shared/scenarios";
import { isLiveFieldId, parseLiveFieldId } from "@/lib/fieldId";
import { intlTag, type Locale } from "@/lib/i18n/locales";
import type { TFunction } from "@/lib/i18n/translate";
import { regionFor, regionLabel } from "@/lib/regions";
import type { FieldConfig, SavedCompare, SavedField } from "@/lib/saved";

/** A field of the frozen sample set, as the server page hands it over (plain strings only). */
export type KnownField = { id: string; name: string; place: string; region: string };

/** One card on the page: a saved field, with its setup when it has one, or a setup whose field is not saved. */
export type CardItem = { fieldId: string; saved: SavedField | null; config: FieldConfig | null };

/** The point a card is about: the saved coordinates, else the point inside a live id, else null. */
function pointOf(fieldId: string, saved: SavedField | null): { lat: number; lon: number } | null {
  if (saved && typeof saved.lat === "number" && typeof saved.lon === "number" && Number.isFinite(saved.lat) && Number.isFinite(saved.lon)) {
    return { lat: saved.lat, lon: saved.lon };
  }
  return isLiveFieldId(fieldId) ? parseLiveFieldId(fieldId) : null;
}

/** The name on a card: the grower's own name, else the sample field's name, else "A point you picked". */
export function cardTitle(item: CardItem, known: KnownField | undefined, t: TFunction): string {
  const own = item.saved?.name?.trim();
  if (own) return own;
  if (known?.name) return known.name;
  if (isLiveFieldId(item.fieldId)) return t("auth.account.card.live");
  return item.fieldId;
}

/** The place line: the sample field's county or state, else a live point's coordinates, else "Place not known". */
export function cardPlace(item: CardItem, known: KnownField | undefined, t: TFunction, locale: Locale): string {
  if (known?.place) return known.place;
  const point = pointOf(item.fieldId, item.saved);
  const coords = point ? formatCoordinates(point.lat, point.lon, locale) : null;
  return coords ?? t("auth.account.card.unknownPlace");
}

/** The growing region, when it is known: the sample field's region, or the region of a live point. */
export function cardRegion(item: CardItem, known: KnownField | undefined, locale: Locale): string | null {
  if (known?.region) return known.region;
  if (!isLiveFieldId(item.fieldId)) return null;
  const point = pointOf(item.fieldId, item.saved);
  return point ? regionLabel(regionFor(point.lat, point.lon), locale) : null;
}

function joinList(items: string[], locale: Locale): string {
  return new Intl.ListFormat(intlTag(locale), { style: "long", type: "conjunction" }).format(items);
}

function weightOf(compare: SavedCompare, key: (typeof CHIPS)[number]["key"]): number {
  const w = compare.weights?.[key];
  return typeof w === "number" && Number.isFinite(w) ? w : BALANCED_WEIGHT;
}

/**
 * The saved Compare setup in plain lines: the climate, which priorities were raised or lowered (or that all
 * were equal) and the limits that are on. "Raised" and "lowered" are measured from the balanced start.
 */
export function compareLines(compare: SavedCompare, t: TFunction, locale: Locale): string[] {
  const lines = [t("auth.account.card.scenario", { name: scenarioText(scenarioFromParam(compare.scenario), locale).name })];

  const raised = CHIPS.filter((c) => weightOf(compare, c.key) > BALANCED_WEIGHT).map((c) => chipLabel(t, c.key));
  const lowered = CHIPS.filter((c) => weightOf(compare, c.key) < BALANCED_WEIGHT).map((c) => chipLabel(t, c.key));
  if (raised.length > 0) lines.push(t("auth.account.card.raised", { list: joinList(raised, locale) }));
  if (lowered.length > 0) lines.push(t("auth.account.card.lowered", { list: joinList(lowered, locale) }));
  if (raised.length === 0 && lowered.length === 0) lines.push(t("auth.account.card.balanced"));

  const limits = LIMITS.filter((l) => compare.limits?.[l.key] === true).map((l) => limitShort(t, l.key));
  if (limits.length > 0) lines.push(t("auth.account.card.limits", { list: joinList(limits, locale) }));
  return lines;
}

/** The planting crop in words ("Cereal rye"), or null when none is picked. */
export function plantCropLabel(config: FieldConfig | null, locale: Locale): string | null {
  const crop = config?.plantCrop;
  return typeof crop === "string" && crop.trim() ? cropLabel(crop, locale) : null;
}

/** The newest saved fields first. Timestamps are ISO text, so comparing the strings sorts them by time. */
function newestFirst(a: { createdAt: string }, b: { createdAt: string }): number {
  return a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0;
}

/**
 * The cards to show: one per saved field, newest first, then one per setup whose field is not saved.
 * Anything without a text field id is skipped (the data layer already checks, this keeps the page safe).
 */
export function buildCards(fields: readonly SavedField[], configs: readonly FieldConfig[]): CardItem[] {
  const byField = new Map<string, FieldConfig>();
  for (const config of configs) if (typeof config?.fieldId === "string") byField.set(config.fieldId, config);

  const saved = fields.filter((f) => typeof f?.fieldId === "string").slice().sort(newestFirst);
  const savedIds = new Set(saved.map((f) => f.fieldId));

  const cards: CardItem[] = saved.map((f) => ({ fieldId: f.fieldId, saved: f, config: byField.get(f.fieldId) ?? null }));
  const setupOnly = [...byField.values()].filter((c) => !savedIds.has(c.fieldId)).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
  for (const config of setupOnly) cards.push({ fieldId: config.fieldId, saved: null, config });
  return cards;
}
