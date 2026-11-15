// Pure helpers for the field story: what goes at the top, the rotation in words, and where the
// crop history comes from. Nothing here invents a value: every helper returns null, "" or an empty
// list when the field file does not carry the fact, and the view then leaves that part out.
// The field file is cast from JSON without validation, so lists are checked before use.

import { cropKind, cropName, historyParts, type CropKind } from "@/components/shared/crops";
import type { LoadedField } from "@/lib/content";
import type { Locale } from "@/lib/i18n/locales";
import { makeT, translate, translateDynamic } from "@/lib/i18n/translate";
import type { Finding, FindingId, Source, Strategy } from "@/lib/types";

/** The five findings, in the order the story shows them. */
export const FINDING_ORDER: readonly FindingId[] = ["bare-months", "risky-seasons", "water-trend", "erosion", "frost"];

export const FINDING_NAME: Record<FindingId, string> = {
  "bare-months": "Bare months",
  "risky-seasons": "Risky seasons",
  "water-trend": "Water trend",
  erosion: "Erosion risk",
  frost: "Frost window",
};

/** What each finding would have shown, for the "Not enough data" card. */
export const FINDING_SHOWS: Record<FindingId, string> = {
  "bare-months": "which months your field sits without a crop",
  "risky-seasons": "which months bring the most dry spells and heat",
  "water-trend": "how rain and soil water have changed over the years",
  erosion: "how likely your soil is to wash away",
  frost: "your usual last spring frost and first fall frost",
};

/** The finding's name ("Bare months" / "Meses sin cobertura") in the given language. */
export function findingName(id: FindingId, locale: Locale = "en"): string {
  return translate(locale, `story.finding.${id}.name`);
}

/** What the finding would have shown, for the "Not enough data" card, in the given language. */
export function findingShows(id: FindingId, locale: Locale = "en"): string {
  return translate(locale, `story.finding.${id}.shows`);
}

function asList<T>(value: readonly T[] | null | undefined): readonly T[] {
  return Array.isArray(value) ? value : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function findingsOf(field: LoadedField): readonly Finding[] {
  return asList(field.findings).filter((f) => isRecord(f) && typeof f.id === "string");
}

export function strategiesOf(field: LoadedField): readonly Strategy[] {
  return asList(field.strategies).filter((s) => isRecord(s) && typeof s.id === "string");
}

/** Crop history entries that have a year and a crop, oldest first. */
export function historyOf(field: LoadedField): { year: number; crop: string }[] {
  return asList(field.cropHistory)
    .filter((h) => isRecord(h) && Number.isFinite(h.year) && typeof h.crop === "string" && h.crop.trim() !== "")
    .sort((a, b) => a.year - b.year);
}

/** The strategy marked as what is grown now. */
export function currentStrategy(field: LoadedField): Strategy | null {
  return strategiesOf(field).find((s) => s.isCurrent === true) ?? null;
}

/**
 * The Field type has no soil key. The erosion finding lists its reasons, and one of them is
 * labelled "Soil": that value is the soil description. `sources` are the soil datasets the same
 * finding cites (empty when none of its sources is a soil dataset).
 */
export function soilDescription(field: LoadedField): { text: string; sources: Source[] } | null {
  const erosion = findingsOf(field).find((f) => f.id === "erosion");
  const data: unknown = erosion?.chart?.data;
  if (!erosion || !isRecord(data) || !Array.isArray(data.reasons)) return null;
  for (const reason of data.reasons as unknown[]) {
    if (!isRecord(reason) || typeof reason.label !== "string" || typeof reason.value !== "string") continue;
    // The label is "Soil" in the data; a translated data layer may write "Suelo".
    if (!/^(soil|suelo)$/.test(reason.label.trim().toLowerCase()) || reason.value.trim() === "") continue;
    const sources = asList(erosion.sources).filter((s) => isRecord(s) && typeof s.dataset === "string" && /soil/i.test(s.dataset));
    return { text: reason.value.trim(), sources };
  }
  return null;
}

export type YearSpan = { first: number; last: number; label: string };

/** First and last year on record; the label uses the same dash as the data ("2015–2025"). */
export function yearSpan(history: readonly { year: number }[]): YearSpan | null {
  if (history.length === 0) return null;
  const years = history.map((h) => h.year);
  const first = Math.min(...years);
  const last = Math.max(...years);
  return { first, last, label: first === last ? `${first}` : `${first}–${last}` };
}

const CROPLAND_DATA_LAYER = /cropland data layer|cropscape/i;

/**
 * The USDA Cropland Data Layer source for the crop history strip. The Source object is reused from
 * the data (a strategy's evidence first, then a finding), with the years taken from the crop
 * history itself. Null when the field file never cites the Cropland Data Layer.
 */
export function cropHistorySource(field: LoadedField): Source | null {
  const cited: unknown[] = [
    ...strategiesOf(field).flatMap((s) => asList(s.evidence).map((e) => (isRecord(e) ? e.source : null))),
    ...findingsOf(field).flatMap((f) => asList(f.sources)),
  ];
  const found = cited.find(
    (s): s is Source => isRecord(s) && typeof s.dataset === "string" && typeof s.url === "string" && CROPLAND_DATA_LAYER.test(s.dataset),
  );
  if (!found) return null;
  const span = yearSpan(historyOf(field));
  return span ? { ...found, years: span.label } : found;
}

const PLURAL: Record<string, string> = { soybean: "soybeans" };

function plural(name: string): string {
  return PLURAL[name] ?? name;
}

/**
 * True when the field file itself says soybeans follow wheat in the same year: the rotation label
 * says "double-crop", or a year of the crop history holds wheat and soybean together.
 */
function doubleCropOnRecord(field: LoadedField): boolean {
  const label = typeof field.rotation?.label === "string" ? field.rotation.label : "";
  if (/double[- ]?crop/i.test(label)) return true;
  return historyOf(field).some((h) => historyParts(h.crop).some((p) => p.kind === "dcsoy"));
}

/**
 * The rotation as a grower would say it: "corn, then wheat with double-crop soybeans".
 * Built from field.rotation.sequence; "" when there is no sequence.
 */
export function rotationInWords(field: LoadedField, locale: Locale = "en"): string {
  const t = makeT(locale);
  const show = (name: string) => (locale === "en" ? plural(name) : cropName(name, locale));
  const names = asList(field.rotation?.sequence)
    .filter((s): s is string => typeof s === "string")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (names.length === 0) return "";
  if (new Set(names).size === 1) return t("shared.crop.everyYear", { crop: show(names[0]) });

  const doubleCrop = doubleCropOnRecord(field);
  const steps: string[] = [];
  for (let i = 0; i < names.length; ) {
    const name = names[i];
    const next = names[i + 1];
    if (doubleCrop && next !== undefined && cropKind(name) === "wheat" && cropKind(next) === "soybean") {
      steps.push(t("story.rotation.withDoubleCrop", { wheat: locale === "en" ? name : cropName(name, locale), soy: show(next) }));
      i += 2;
      continue;
    }
    let run = 1;
    while (names[i + run] === name) run++;
    steps.push(run > 1 ? t("story.rotation.forYears", { crop: show(name), count: run }) : show(name));
    i += run;
  }
  return steps.length === 1 ? t("shared.crop.everyYear", { crop: steps[0] }) : steps.join(t("shared.crop.then"));
}

/** Crop colour kinds for a sequence, in order (soybean right after wheat is double-crop). */
export function sequenceKinds(sequence: readonly string[] | null | undefined): (CropKind | null)[] {
  const names = asList(sequence).filter((s): s is string => typeof s === "string" && s.trim() !== "");
  return historyParts(names.join("/")).map((p) => p.kind);
}

const COUNT_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

/** 3 -> "three" ("tres"); 12 -> "12". Pass `capital` to start a sentence with it ("Three"). */
export function countWord(n: number, capital = false, locale: Locale = "en"): string {
  const word = locale === "en" ? (COUNT_WORDS[n] ?? `${n}`) : translateDynamic(locale, `story.count.${n}`, `${n}`);
  return capital ? word[0].toUpperCase() + word.slice(1) : word;
}

/** "34.98° N, 80.47° W" ("34.98° N, 80.47° O" in Spanish), or null when the field has no usable point. */
export function formatCoordinates(lat: number, lon: number, locale: Locale = "en"): string | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const part = (value: number, positive: string, negative: string) =>
    `${Math.abs(value).toFixed(2)}° ${value >= 0 ? positive : negative}`;
  const c = (key: "n" | "s" | "e" | "w") => translate(locale, `shared.compass.${key}`);
  return `${part(lat, c("n"), c("s"))}, ${part(lon, c("e"), c("w"))}`;
}
