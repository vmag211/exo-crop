// Growing regions for the rotation side of Exo Crop. Pure, no I/O, safe on server and client.
//
// A region says which planting calendar, rotation catalog, crop traits and regional defaults a field
// uses. The boxes in `regionFor` are ROUGH rectangles, good enough to pick a sensible calendar for a
// point, not agricultural zone maps: the result is always shown as "typical", never as a measurement.
// Nothing here has a '@/' import so the file also compiles to plain CommonJS for smoke tests.

import type { Locale } from "./i18n/locales";

export const REGIONS = [
  "piedmont",
  "choluteca",
  "southeast",
  "cornbelt",
  "plains",
  "delta",
  "california",
  "dry-corridor",
  "north-china-plain",
  "northeast-china",
  "loess-plateau",
  "yangtze",
  "temperate",
  "tropical",
] as const;

export type Region = (typeof REGIONS)[number];

export function isRegion(v: unknown): v is Region {
  return typeof v === "string" && (REGIONS as readonly string[]).includes(v);
}

export const REGION_LABEL: Record<Region, string> = {
  piedmont: "North Carolina Piedmont",
  choluteca: "Choluteca, Honduras",
  southeast: "Southeastern US",
  cornbelt: "Corn Belt",
  plains: "Great Plains",
  delta: "Mississippi Delta",
  california: "California Central Valley",
  "dry-corridor": "Central American Dry Corridor",
  "north-china-plain": "North China Plain",
  "northeast-china": "Northeast China",
  "loess-plateau": "Loess Plateau, China",
  yangtze: "Lower Yangtze, China",
  temperate: "Temperate latitudes",
  tropical: "Tropical latitudes",
};

// Spanish names for the same regions. Kept here, with no import, so this file still compiles on its own;
// the type-only import below is erased at build time.
const REGION_LABEL_ES: Record<Region, string> = {
  piedmont: "Piedmont de Carolina del Norte",
  choluteca: "Choluteca, Honduras",
  southeast: "Sureste de EE. UU.",
  cornbelt: "Cinturón del Maíz",
  plains: "Grandes Llanuras",
  delta: "Delta del Misisipi",
  california: "Valle Central de California",
  "dry-corridor": "Corredor Seco Centroamericano",
  "north-china-plain": "Llanura del Norte de China",
  "northeast-china": "Noreste de China",
  "loess-plateau": "Meseta de Loess, China",
  yangtze: "Bajo Yangtsé, China",
  temperate: "Latitudes templadas",
  tropical: "Latitudes tropicales",
};

/** The name of a region in the given language ("Corn Belt" / "Cinturón del Maíz"). REGION_LABEL is the English one. */
export function regionLabel(region: Region, locale: Locale = "en"): string {
  return locale === "es" ? REGION_LABEL_ES[region] : REGION_LABEL[region];
}

/** The regions that lie in the United States (their numbers read in inches and pounds). */
const US_REGIONS: readonly Region[] = ["piedmont", "southeast", "cornbelt", "plains", "delta", "california"];

export function isUsRegion(region: Region): boolean {
  return US_REGIONS.includes(region);
}

const DRY_CORRIDOR_CODES = ["GT", "SV", "HN", "NI"];
const DRY_CORRIDOR_NAMES = ["GUATEMALA", "EL SALVADOR", "HONDURAS", "NICARAGUA"];
const CHINA_NAMES = ["CN", "CHN", "CHINA", "PEOPLE'S REPUBLIC OF CHINA"];
const US_NAMES = ["US", "USA", "UNITED STATES", "UNITED STATES OF AMERICA"];

type Box = { lat: [number, number]; lon: [number, number] };
const inBox = (lat: number, lon: number, b: Box) =>
  lat >= b.lat[0] && lat <= b.lat[1] && lon >= b.lon[0] && lon <= b.lon[1];

// Rough boxes, checked in this order (first match wins, so the smaller, more specific ones come first).
const CALIFORNIA: Box = { lat: [34.8, 40.8], lon: [-122.7, -118.6] }; // Central Valley
const DELTA: Box = { lat: [31, 37], lon: [-92.6, -89.4] }; // Mississippi alluvial valley
const CORNBELT: Box = { lat: [38.5, 47], lon: [-98.5, -80.5] };
const PLAINS: Box[] = [
  { lat: [31, 41], lon: [-104, -96.5] },
  { lat: [41, 49], lon: [-104, -98.5] },
];
const PIEDMONT: Box = { lat: [33.6, 37.5], lon: [-83.5, -77.8] };
const SOUTHEAST: Box = { lat: [29.5, 35], lon: [-88.5, -76] };

// China's main grain regions, as rough boxes (first match wins). They follow the cropping-system zones of
// the crop-phenology literature (for example ChinaCropPhen1km, Luo et al. 2020, https://doi.org/10.5194/essd-12-197-2020):
// the Northeast plain (one summer crop), the Loess Plateau west of the Taihang mountains (dryland), the North
// China Plain between the Taihang mountains and the sea, south to about the Huai River (33 degrees N) (winter wheat then summer
// maize), and the lower and middle Yangtze south of it (rice then a winter crop).
const NORTHEAST_CHINA: Box = { lat: [40.5, 53.5], lon: [119, 135.5] };
const LOESS_PLATEAU: Box = { lat: [33.8, 40.5], lon: [101, 112.8] };
const NORTH_CHINA_PLAIN: Box = { lat: [33, 40.5], lon: [112.8, 122.8] };
const YANGTZE: Box = { lat: [27.5, 33], lon: [108, 122.5] };

/**
 * The region for a point. `countryCode` (ISO-2, or a country name) is optional: Guatemala, El Salvador,
 * Honduras and Nicaragua are the whole Dry Corridor for this demo; a country other than the US skips
 * the US boxes (the Corn Belt box would otherwise swallow part of Ontario). China ("CN") or no country at all
 * checks the four Chinese grain-region boxes; other Chinese land falls through to "temperate" or "tropical". Never returns "choluteca":
 * only the frozen demo field uses it. Beyond 60 degrees of latitude there is no growing calendar that
 * fits, so the result is "temperate" and callers should say the calendar is a poor match.
 */
export function regionFor(lat: number, lon: number, countryCode?: string | null): Region {
  const cc = typeof countryCode === "string" ? countryCode.trim().toUpperCase() : "";
  if (DRY_CORRIDOR_CODES.includes(cc) || DRY_CORRIDOR_NAMES.includes(cc)) return "dry-corridor";
  const china = CHINA_NAMES.includes(cc);
  if ((china || cc === "") && Number.isFinite(lat) && Number.isFinite(lon)) {
    if (inBox(lat, lon, NORTHEAST_CHINA)) return "northeast-china";
    if (inBox(lat, lon, LOESS_PLATEAU)) return "loess-plateau";
    if (inBox(lat, lon, NORTH_CHINA_PLAIN)) return "north-china-plain";
    if (inBox(lat, lon, YANGTZE)) return "yangtze";
  }
  const notUs = cc !== "" && !US_NAMES.includes(cc);
  if (!notUs && Number.isFinite(lat) && Number.isFinite(lon)) {
    if (inBox(lat, lon, CALIFORNIA)) return "california";
    if (inBox(lat, lon, DELTA)) return "delta";
    if (inBox(lat, lon, CORNBELT)) return "cornbelt";
    if (PLAINS.some((b) => inBox(lat, lon, b))) return "plains";
    if (inBox(lat, lon, PIEDMONT)) return "piedmont";
    if (inBox(lat, lon, SOUTHEAST)) return "southeast";
  }
  if (Math.abs(lat) <= 23.5) return "tropical";
  return "temperate";
}

/**
 * The region of a field. `_meta.region` wins when it is a real region; the frozen Choluteca field (id
 * "choluteca" or `_meta.coarse`) is "choluteca"; anything else is found from its point (and its
 * `_meta.country`, when a live field carries one).
 */
export function regionOfField(field: {
  id: string;
  lat: number;
  lon: number;
  _meta?: { region?: unknown; coarse?: boolean; country?: unknown };
}): Region {
  const meta = field._meta;
  if (meta && isRegion(meta.region)) return meta.region;
  if (field.id === "choluteca" || meta?.coarse === true) return "choluteca";
  return regionFor(field.lat, field.lon, typeof meta?.country === "string" ? meta.country : null);
}

/**
 * How many months this place's calendar sits from the region's base calendar (0 = the base).
 * - Southern-hemisphere temperate land runs the northern calendar six months later.
 * - Tropical land moves the Central American calendar (rains start in May, month 4 when 0-based) to
 *   this place's rainy-season onset: the first month of its wettest five consecutive months (wrapping
 *   the year). Without a monthly rainfall record the shift is 0 (the Central American calendar).
 * - Every other region has a fixed calendar.
 * `monthlyRainMm` is Jan..Dec (12 numbers, mm per month).
 */
export function seasonShiftMonths(region: Region, lat: number, monthlyRainMm?: number[] | null): number {
  if (region === "temperate") return lat < 0 ? 6 : 0;
  if (region !== "tropical") return 0;
  if (!monthlyRainMm || monthlyRainMm.length !== 12 || monthlyRainMm.some((v) => !Number.isFinite(v))) return 0;
  let bestStart = 0;
  let best = -Infinity;
  for (let start = 0; start < 12; start++) {
    let sum = 0;
    for (let k = 0; k < 5; k++) sum += monthlyRainMm[(start + k) % 12];
    if (sum > best + 1e-9) {
      best = sum;
      bestStart = start;
    }
  }
  return (((bestStart - 4) % 12) + 12) % 12;
}

const wrapMonth = (m: number) => (((m - 1) % 12) + 12) % 12 + 1;
const range = (from: number, to: number): number[] => {
  const out: number[] = [];
  for (let m = from; ; m = wrapMonth(m + 1)) {
    out.push(m);
    if (m === to || out.length === 12) break;
  }
  return out;
};
const shifted = (months: number[], shift: number) => months.map((m) => wrapMonth(m + Math.round(shift)));

/** The base growing-season months (1-12) of a region: the crop season, before any shift. */
const GROWING: Record<Region, number[]> = {
  piedmont: range(4, 9), // April-September (the pipeline's Charlotte growing season)
  southeast: range(4, 10),
  cornbelt: range(5, 9),
  plains: range(4, 9),
  delta: range(4, 9),
  california: range(4, 10), // irrigated season
  choluteca: range(5, 10), // May-October rains (the pipeline's Honduras growing season)
  "dry-corridor": range(5, 10),
  // Winter wheat greens up in March, summer maize is harvested around the start of October.
  "north-china-plain": range(3, 9),
  "northeast-china": range(5, 9), // one summer crop, sown late April-May, harvested September-October
  "loess-plateau": range(3, 9), // winter wheat's spring growth, then the summer rains (fallow or spring maize)
  yangtze: range(6, 10), // rice season
  temperate: range(4, 9),
  tropical: range(5, 10), // the Central American calendar, moved by `shift`
};

/** The months (1-12) of the crop season for the region, moved by `shift` months. */
export function growingMonths(region: Region, shift: number): number[] {
  return shifted(GROWING[region], shift);
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** [6,7,8] -> "June–August"; one month -> "June"; wraps the year ([11,12,1,2,3] -> "November–March"). */
export function monthRangeWord(months: readonly number[]): string {
  if (months.length === 0) return "";
  const first = MONTH_NAMES[wrapMonth(months[0]) - 1];
  const last = MONTH_NAMES[wrapMonth(months[months.length - 1]) - 1];
  return months.length === 1 ? first : `${first}–${last}`;
}

/**
 * The months (1-12) a rainfall or soil-water trend is read over, and those months as words.
 * Summer rain in the US and temperate regions (June-August, shifted for the southern hemisphere),
 * the rain season November-March in California, May-October in the Dry Corridor, and for the tropics
 * the six rainiest consecutive months of the shifted Central American calendar.
 */
export function trendMonths(region: Region, shift: number): { months: number[]; word: string } {
  let base: number[];
  switch (region) {
    case "california":
      base = range(11, 3);
      break;
    case "choluteca":
    case "dry-corridor":
    case "tropical":
      base = range(5, 10);
      break;
    default:
      base = range(6, 8);
  }
  const months = shifted(base, shift);
  return { months, word: monthRangeWord(months) };
}
