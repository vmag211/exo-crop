// The fixed crop colour map: every strip, season bar, legend and map uses these and nothing else.
// Colours are the --color-crop-* tokens in src/app/globals.css.

// Relative imports (not "@/"): src/lib/live scripts load this file outside Next.
import type { Locale } from "../../lib/i18n/locales";
import { translate, translateDynamic } from "../../lib/i18n/translate";

export type CropKind =
  | "corn"
  | "soybean"
  | "wheat"
  | "dcsoy"
  | "sorghum"
  | "hay"
  | "cover"
  | "bare"
  | "cotton"
  | "rice"
  | "beans"
  | "other";

export type CropStyle = {
  kind: CropKind;
  /** Legend label for the colour family. */
  family: string;
  /** CSS colour (a token variable). */
  color: string;
  /** Tailwind / CSS class that paints the fill, including the stripe or hatch. */
  fillClass: string;
};

export const CROP_STYLES: Record<CropKind, CropStyle> = {
  corn: { kind: "corn", family: "Corn", color: "var(--color-crop-corn)", fillClass: "bg-crop-corn" },
  soybean: { kind: "soybean", family: "Soybean", color: "var(--color-crop-soybean)", fillClass: "bg-crop-soybean" },
  wheat: { kind: "wheat", family: "Wheat", color: "var(--color-crop-wheat)", fillClass: "bg-crop-wheat" },
  dcsoy: {
    kind: "dcsoy",
    family: "Double-crop soybean",
    color: "var(--color-crop-dcsoy)",
    fillClass: "bg-crop-dcsoy",
  },
  sorghum: { kind: "sorghum", family: "Sorghum", color: "var(--color-crop-sorghum)", fillClass: "bg-crop-sorghum" },
  hay: { kind: "hay", family: "Hay or pasture", color: "var(--color-crop-hay)", fillClass: "bg-crop-hay" },
  cover: { kind: "cover", family: "Cover crop", color: "var(--color-sage)", fillClass: "fill-cover-stripe" },
  bare: { kind: "bare", family: "Bare soil", color: "var(--color-cream)", fillClass: "fill-bare-hatch" },
  // Added for live fields in regions beyond the demo. Loam text passes 4.5:1 on every one of these
  // fills (line 10.8, sky 5.4, teal-soft 12.8, sage 8.2), so none is in WHITE_TEXT_FILLS.
  cotton: { kind: "cotton", family: "Cotton", color: "var(--color-line)", fillClass: "bg-line" },
  rice: { kind: "rice", family: "Rice", color: "var(--color-sky)", fillClass: "bg-sky" },
  beans: { kind: "beans", family: "Beans", color: "var(--color-teal-soft)", fillClass: "bg-teal-soft" },
  other: { kind: "other", family: "Other crop", color: "var(--color-sage)", fillClass: "bg-sage" },
};

/** The legend name of a colour family in the given language ("Corn" / "Maíz"). English by default. */
export function cropFamily(kind: CropKind, locale: Locale = "en"): string {
  return translate(locale, `shared.cropFamily.${kind}`);
}

/** Legend order. */
export const CROP_KIND_ORDER: CropKind[] = [
  "corn",
  "soybean",
  "wheat",
  "dcsoy",
  "sorghum",
  "hay",
  "cover",
  "bare",
  "cotton",
  "rice",
  "beans",
  "other",
];

/** Text on a crop fill is loam, except on these, where only white passes 4.5:1. None today: the cover-crop fill is sage (loam 8.2:1). */
export const WHITE_TEXT_FILLS: ReadonlySet<CropKind> = new Set<CropKind>();

// USDA Cropland Data Layer class codes -> crop kind.
// Source: https://www.nass.usda.gov/Research_and_Science/Cropland/metadata/meta.php (CDL legend)
export const CDL_CODE_TO_KIND: Record<number, CropKind> = {
  1: "corn",
  5: "soybean",
  24: "wheat",
  26: "dcsoy", // double crop winter wheat / soybeans
  4: "sorghum",
  36: "hay", // alfalfa
  37: "hay", // other hay / non-alfalfa
  176: "hay", // grassland / pasture
  2: "cotton",
  3: "rice",
  42: "beans", // dry beans
  22: "wheat", // durum wheat
  23: "wheat", // spring wheat
  61: "bare", // fallow / idle cropland
  21: "other", // barley
  28: "other", // oats
  6: "other", // sunflower
  10: "other", // peanuts
  43: "other", // potatoes
};

const NAME_RULES: [RegExp, CropKind][] = [
  [/bare|fallow/i, "bare"],
  [/double[- ]crop|dc[- ]?soy/i, "dcsoy"],
  [/rye|clover|vetch|triticale|velvet bean|mucuna|cover|oats?\b|radish/i, "cover"],
  [/corn|maize/i, "corn"],
  [/soy/i, "soybean"],
  [/wheat/i, "wheat"],
  [/sorghum|milo|maicillo/i, "sorghum"],
  [/hay|pasture|grass|alfalfa/i, "hay"],
  // Rules below were added for live fields. They come last so every name above keeps its kind
  // ("soybeans" is soy, "velvet bean" is a cover, "oats" stays a cover).
  [/cotton/i, "cotton"],
  [/\brice\b/i, "rice"],
  [/\bbeans?\b|frijol|dry beans/i, "beans"],
  [/barley|sunflower|peanut|potato|tomato|tobacco|canola|sugar ?cane|vegetable/i, "other"],
];

/** Crop kind for a crop name as written in data/ (lowercase names such as "cereal rye"). */
export function cropKind(name: string): CropKind | null {
  for (const [re, kind] of NAME_RULES) if (re.test(name)) return kind;
  return null;
}

/**
 * A crop name as written in data/ ("cereal rye", "Corn") in the given language, lower case:
 * "cereal rye" -> "centeno". A name with no translation comes back as written (trimmed).
 */
export function cropName(name: string, locale: Locale = "en"): string {
  const trimmed = name.trim();
  if (locale === "en" || !trimmed) return trimmed;
  return translateDynamic(locale, `shared.cropName.${trimmed.toLowerCase()}`, trimmed);
}

/** "cereal rye" -> "Cereal rye" (English), "Centeno" (Spanish). */
export function cropLabel(name: string, locale: Locale = "en"): string {
  const text = cropName(name, locale);
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

/**
 * A cropHistory entry may hold two crops in one year ("wheat/soybean" = wheat, then double-crop
 * soybean). Returns the parts in order with their kinds; the soybean after wheat is double-crop.
 */
export function historyParts(crop: string): { name: string; kind: CropKind | null }[] {
  const names = crop.split("/").map((s) => s.trim()).filter(Boolean);
  return names.map((name, i) => {
    const kind = cropKind(name);
    const afterWheat = i > 0 && cropKind(names[i - 1]) === "wheat";
    return { name, kind: kind === "soybean" && afterWheat ? "dcsoy" : kind };
  });
}

/** ["corn", "wheat", "soybean"] -> "corn, then wheat, then soybean". */
export function sequenceInWords(sequence: readonly string[], locale: Locale = "en"): string {
  if (sequence.length === 0) return "";
  if (sequence.length === 1) return translate(locale, "shared.crop.everyYear", { crop: cropName(sequence[0], locale) });
  return sequence.map((name) => cropName(name, locale)).join(translate(locale, "shared.crop.then"));
}
