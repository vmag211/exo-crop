// What a region's typical rotation is, and who a grower there should call. Used when a point has no
// crop record (every point outside the US, and any US point the Cropland Data Layer does not cover),
// and for the "ask ..." lines in the cards. Pure, no I/O.
//
// The assumed rotations are stated as assumptions everywhere they appear: nobody has measured what this
// field grows, and a wrong guess changes the comparison, so the cards say so.

import type { Region } from "../../regions";
import type { Years } from "./years";

export type Assumed = {
  label: string;
  years: Years;
  /** "the usual Corn Belt rotation": completes "Assumed corn → soybean, ...". */
  phrase: string;
};

export const ASSUMED: Record<Region, Assumed> = {
  piedmont: { label: "Corn → Soybean", years: [["corn"], ["soybean"]], phrase: "a common North Carolina Piedmont rotation" },
  choluteca: { label: "Maize every year", years: [["maize"]], phrase: "the usual practice around Choluteca" },
  southeast: { label: "Cotton → Corn", years: [["cotton"], ["corn"]], phrase: "a common Southeastern rotation" },
  cornbelt: { label: "Corn → Soybean", years: [["corn"], ["soybean"]], phrase: "the usual Corn Belt rotation" },
  plains: { label: "Wheat every year", years: [["wheat"]], phrase: "the common dryland system on the Great Plains" },
  delta: { label: "Soybean every year", years: [["soybean"]], phrase: "a common Mississippi Delta practice" },
  california: {
    label: "Corn silage every year",
    years: [["corn-silage"]],
    phrase: "a common dairy-region crop in the Central Valley",
  },
  "dry-corridor": { label: "Maize every year", years: [["maize"]], phrase: "the usual practice in the Dry Corridor" },
  // China. A double crop is listed in the year its summer crop is planted: summer maize sown in June after the
  // wheat harvest, then winter wheat sown in October and harvested the next June.
  "north-china-plain": {
    label: "Wheat / Maize every year",
    years: [["corn", "wheat"]],
    phrase: "the winter wheat-summer maize double crop that dominates the North China Plain",
  },
  "northeast-china": {
    label: "Maize every year",
    years: [["corn"]],
    phrase: "the continuous spring maize common on Northeast China's black soils",
  },
  "loess-plateau": {
    label: "Wheat every year",
    years: [["wheat"]],
    phrase: "the dryland winter wheat with a summer fallow common on the Loess Plateau",
  },
  yangtze: {
    label: "Rice / Wheat every year",
    years: [["rice", "wheat"]],
    phrase: "the rice-wheat double crop common in the lower Yangtze",
  },
  // A cereal rotation fits a generic temperate place (the UK, Argentina and Europe grow wheat and maize far more
  // than Corn Belt maize and soybean). Winter wheat is listed in the year it is sown (after the maize harvest)
  // and is harvested the next year, so the cycle reads Wheat, then Maize.
  temperate: {
    label: "Wheat → Maize",
    years: [[], ["wheat", "corn"]],
    phrase: "a common cereal rotation on temperate cropland",
  },
  tropical: { label: "Maize every year", years: [["maize"]], phrase: "a common staple crop in the tropics" },
};

/** The local people a grower should ask, by region. */
export const CONTACT: Record<Region, string> = {
  piedmont: "NC State Extension (your county center)",
  choluteca: "DICTA, Honduras's agricultural technology agency",
  southeast: "UGA Extension (or your state's extension service)",
  cornbelt: "your state extension service (for example Iowa State Extension)",
  plains: "K-State Research and Extension (or your state's extension service)",
  delta: "University of Arkansas or Mississippi State Extension",
  california: "UC Cooperative Extension",
  "dry-corridor":
    "your national agricultural institute (DICTA in Honduras, ICTA in Guatemala, CENTA in El Salvador, INTA in Nicaragua)",
  "north-china-plain":
    "your county agricultural technology extension station (or the Hebei, Shandong or Henan Academy of Agricultural Sciences)",
  "northeast-china":
    "your county agricultural technology extension station (or the Jilin or Heilongjiang Academy of Agricultural Sciences)",
  "loess-plateau": "your county agricultural technology extension station (or Northwest A&F University)",
  yangtze: "your county agricultural technology extension station (or the Jiangsu Academy of Agricultural Sciences)",
  temperate: "your local extension office",
  tropical: "your local extension office",
};

/** Caveats that hold for every card in a region: a common crop the facts table has no row for. */
export const REGION_GAPS: Partial<Record<Region, string[]>> = {
  california: [
    "Processing tomatoes, a major Central Valley crop, are not in our crop facts table, so they are not scored here.",
  ],
  "north-china-plain": [
    "Peanut, also common on the North China Plain, is not in our crop facts table, so it is not scored here.",
  ],
  "loess-plateau": [
    "Millet, potato and apple orchards, common on the Loess Plateau, are not in our crop facts table, so they are not scored here.",
  ],
  yangtze: [
    "Rapeseed, the other common winter crop after rice, and Chinese milk vetch, the local green manure, are not in our crop facts table, so they are not scored here.",
  ],
  southeast: [
    "Peanut, a common cotton rotation partner in the Southeast, is not in our crop facts table, so it is not scored here.",
  ],
};
