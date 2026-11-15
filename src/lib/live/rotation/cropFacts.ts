// A typed TypeScript port of pipeline/rotation/crop_facts.json (the crop traits table), extended for the
// regions beyond the demo. Pure data plus small lookups, no I/O.
//
// Every number is either from a cited page (FAO Irrigation Water Management Training Manual 3 Table 5 for
// seasonal water need, FAO-56 Table 22 for rooting depth, SARE / NRCS cover-crop guides for nitrogen and
// cover timing) or listed under the row's `estimates`. Market scores are Exo Crop's own judgement of how
// easy a crop is to sell near the field, never a USDA statistic. Rows added for the new regions (rice,
// corn silage, winter wheat forage, red clover) are marked the same way.
//
// Calendar groups: the original table had two calendars, "charlotte" and "honduras". They are the
// `piedmont` and `tropics` groups here. `southeast`, `delta`, `midwest`, `plains` and `california` hold cover
// months for the extra regions (derived from the planting windows in src/components/shared/seasons.ts, which
// are rounded from USDA NASS Handbook 628). A crop with no cover months for a group falls back to the
// nearest group, see coverMonthsOf.

import type { Source, SourceProvider } from "../../types";
import type { Region } from "../../regions";

export type CalendarGroup = "piedmont" | "southeast" | "delta" | "midwest" | "plains" | "california" | "tropics";
export type Tolerance = "low" | "medium" | "high";
export type NitrogenDemand = "none" | "low" | "medium" | "high";
export type Residue = "low" | "medium" | "high" | "very-high";
export type CropRowKind = "cash" | "cover" | "forage";

export type Reference = { title: string; publisher: string; provider: SourceProvider | null };

export type Crop = {
  /** Facts-table label, e.g. "cereal rye (cover)". */
  label: string;
  /** The lowercase name used in rotation sequences, which `cropKind` recognises. */
  display: string;
  /** Name inside a rotation title when it differs from `display` ("velvet bean (mucuna)"). */
  titleName?: string;
  name: string;
  kind: CropRowKind;
  family: string;
  lifecycle: string;
  /** mm of crop water need over the growing period [low, high]. */
  waterNeedMm: [number, number];
  rootDepthM: [number, number];
  rootDepth: "shallow" | "medium" | "deep";
  nitrogenFixing: boolean;
  nitrogenFixedKgHa: [number, number];
  nitrogenScavengedKgHa: [number, number];
  nitrogenDemand: NitrogenDemand;
  /** Calendar months (1-12) with living canopy or dense cover, in season order (a wrap past December runs into the next year). */
  coverMonths: Partial<Record<CalendarGroup, number[]>>;
  heatTolerance: Tolerance;
  droughtTolerance: Tolerance;
  frostTolerance: Tolerance;
  /** MM-DD ranges for planting and harvest (or termination for a cover crop), where the original table had them. */
  windows: Partial<Record<CalendarGroup, { plant: [string, string]; harvest: [string, string] }>>;
  residue: Residue;
  organicMatterNotes: string;
  sensitiveStages: string;
  pestNotes: string[];
  marketNotes: string;
  /** 0-100, our own judgement (an assumption). */
  marketScore: number;
  marketScoreByRegion?: Partial<Record<Region, number>>;
  /** URLs, each described under REFERENCES. */
  citations: string[];
  /** Values on this row that are estimates, not read from a cited page. */
  estimates: string[];
  /** Extra evidence lines that quote a cited page (a number and the URL that states it). */
  evidenceLines?: { text: string; url: string }[];
};

export const REFERENCES: Record<string, Reference> = {
  "https://www.fao.org/4/s2022e/s2022e02.htm": {
    "title": "Irrigation Water Management Training Manual 3: Irrigation Water Needs, Ch. 2 Crop water needs (Table 4 growing periods, Table 5 seasonal crop water needs)",
    "publisher": "FAO",
    "provider": "FAO"
  },
  "https://www.fao.org/4/x0490e/x0490e0e.htm": {
    "title": "FAO Irrigation and Drainage Paper 56, Crop evapotranspiration, Ch. 8 (Table 22: rooting depth and depletion fraction)",
    "publisher": "FAO",
    "provider": "FAO"
  },
  "https://gaez.fao.org/": {
    "title": "FAO/IIASA Global Agro-Ecological Zones (GAEZ v4) crop suitability",
    "publisher": "FAO",
    "provider": "FAO"
  },
  "https://www.sare.org/resources/managing-cover-crops-profitably-3rd-edition/": {
    "title": "Managing Cover Crops Profitably, 3rd edition",
    "publisher": "SARE (USDA NIFA program)",
    "provider": "USDA"
  },
  "https://www.sare.org/publications/managing-cover-crops-profitably/nonlegume-cover-crops/cereal-rye/": {
    "title": "Managing Cover Crops Profitably: Cereal rye",
    "publisher": "SARE (USDA NIFA program)",
    "provider": "USDA"
  },
  "https://www.sare.org/publications/managing-cover-crops-profitably/legume-cover-crops/crimson-clover/": {
    "title": "Managing Cover Crops Profitably: Crimson clover",
    "publisher": "SARE (USDA NIFA program)",
    "provider": "USDA"
  },
  "https://www.sare.org/publications/managing-cover-crops-profitably/legume-cover-crops/hairy-vetch/": {
    "title": "Managing Cover Crops Profitably: Hairy vetch",
    "publisher": "SARE (USDA NIFA program)",
    "provider": "USDA"
  },
  "https://www.sare.org/publications/managing-cover-crops-profitably/crop-rotation-with-cover-crops/": {
    "title": "Managing Cover Crops Profitably: Crop rotation with cover crops",
    "publisher": "SARE (USDA NIFA program)",
    "provider": "USDA"
  },
  "https://plants.sc.egov.usda.gov/DocumentLibrary/plantguide/pdf/pg_seca6.pdf": {
    "title": "USDA NRCS Plant Guide: Cereal rye (Secale cereale)",
    "publisher": "USDA NRCS",
    "provider": "USDA"
  },
  "https://plants.sc.egov.usda.gov/DocumentLibrary/plantguide/pdf/pg_trin3.pdf": {
    "title": "USDA NRCS Plant Guide: Crimson clover (Trifolium incarnatum)",
    "publisher": "USDA NRCS",
    "provider": "USDA"
  },
  "https://plants.sc.egov.usda.gov/DocumentLibrary/plantguide/pdf/pg_vivi.pdf": {
    "title": "USDA NRCS Plant Guide: Hairy vetch (Vicia villosa)",
    "publisher": "USDA NRCS",
    "provider": "USDA"
  },
  "https://www.ams.usda.gov/market-news": {
    "title": "USDA AMS Market News",
    "publisher": "USDA AMS",
    "provider": "USDA"
  },
  "https://corn.ces.ncsu.edu/corn-production-information/management-for-late-planted-corn": {
    "title": "NC State Extension Corn Portal: Management for late planted corn",
    "publisher": "NC State Extension",
    "provider": null
  },
  "https://content.ces.ncsu.edu/north-carolina-soybean-production-guide/soybean-planting-decisions": {
    "title": "North Carolina Soybean Production Guide: Planting decisions (optimum April 20 - May 20, May 1 best)",
    "publisher": "NC State Extension",
    "provider": null
  },
  "https://content.ces.ncsu.edu/north-carolina-soybean-production-guide/rotational-considerations": {
    "title": "North Carolina Soybean Production Guide: Soil health, tillage, cover crops and crop rotation",
    "publisher": "NC State Extension",
    "provider": null
  },
  "https://content.ces.ncsu.edu/north-carolina-soybean-production-guide/8-soybean-nematode-management": {
    "title": "North Carolina Soybean Production Guide: Soybean nematode management",
    "publisher": "NC State Extension",
    "provider": null
  },
  "https://content.ces.ncsu.edu/north-carolina-organic-commodities-production-guide/chapter-4-crop-production-management-organic-wheat-and-small-grains": {
    "title": "NC Organic Commodities Production Guide, Ch. 4: Wheat and small grains (planting dates, Hessian fly, head scab)",
    "publisher": "NC State Extension",
    "provider": null
  },
  "https://officialvarietytesting.ces.ncsu.edu/2-year-doublecrop-sorghum-2018-19": {
    "title": "NC State Official Variety Testing: double-crop grain sorghum",
    "publisher": "NC State Extension",
    "provider": null
  },
  "https://cals.ncsu.edu/agricultural-and-resource-economics/wp-content/uploads/sites/46/2024/12/Sorghum-2025.pdf": {
    "title": "NC State Agricultural and Resource Economics: Grain sorghum enterprise budget 2025",
    "publisher": "NC State University",
    "provider": null
  },
  "https://content.ces.ncsu.edu/planting-guide-for-forage-crops-in-north-carolina": {
    "title": "Planting Guide for Forage Crops in North Carolina",
    "publisher": "NC State Extension",
    "provider": null
  },
  "https://content.ces.ncsu.edu/forages-and-forage-utilization-in-north-carolina": {
    "title": "Forages and Forage Utilization in North Carolina",
    "publisher": "NC State Extension",
    "provider": null
  },
  "https://idrc-crdi.ca/en/books/cover-crops-hillside-agriculture-farmer-innovation-mucuna": {
    "title": "Buckles, Triomphe and Sain (1998), Cover Crops in Hillside Agriculture: Farmer Innovation with Mucuna",
    "publisher": "IDRC / CIMMYT",
    "provider": null
  },
  "https://agritrop.cirad.fr/482255/": {
    "title": "Adoption of mucuna in the farming systems of northern Honduras",
    "publisher": "CIRAD",
    "provider": null
  },
  "https://ideas.repec.org/p/ags/cimmew/7676.html": {
    "title": "Sain and Buckles, Economic analysis of the abonera (maize-mucuna) system, Atlantic coast of Honduras (CIMMYT working paper)",
    "publisher": "CIMMYT",
    "provider": null
  },
  "https://www.fao.org/4/Y5682e/y5682e09.htm": {
    "title": "Proceedings of the FAO Rice Conference: water requirements of irrigated rice (900-2,250 mm per season in total, against 400-600 mm for other cereals)",
    "publisher": "FAO",
    "provider": "FAO"
  },
  "https://www.sare.org/publications/managing-cover-crops-profitably/legume-cover-crops/red-clover/": {
    "title": "Managing Cover Crops Profitably: Red clover",
    "publisher": "SARE (USDA NIFA program)",
    "provider": "USDA"
  },
  "https://esmis.nal.usda.gov/publication/usual-planting-and-harvesting-dates-us-field-crops": {
    "title": "USDA NASS Field Crops Usual Planting and Harvesting Dates (Agricultural Handbook 628, October 2010)",
    "publisher": "USDA NASS",
    "provider": "USDA"
  },
  "https://www.fao.org/giews/countrybrief/country.jsp?code=HND": {
    "title": "FAO GIEWS Country Brief: Honduras (primera and postrera maize seasons)",
    "publisher": "FAO GIEWS",
    "provider": "FAO"
  },
  "https://www.fao.org/giews/countrybrief/country.jsp?code=CHN": {
    "title": "FAO GIEWS Country Brief: China (winter wheat and summer crop seasons)",
    "publisher": "FAO GIEWS",
    "provider": "FAO"
  }
};

export const CROPS: Record<string, Crop> = {
  "corn": {
    "label": "corn",
    "display": "corn",
    "name": "Corn (grain)",
    "kind": "cash",
    "family": "grass",
    "lifecycle": "summer annual",
    "waterNeedMm": [500, 800],
    "rootDepthM": [1.0, 1.7],
    "rootDepth": "deep",
    "nitrogenFixing": false,
    "nitrogenFixedKgHa": [0, 0],
    "nitrogenScavengedKgHa": [0, 0],
    "nitrogenDemand": "high",
    "coverMonths": {
      "piedmont": [5, 6, 7, 8, 9],
      "southeast": [4, 5, 6, 7, 8],
      "midwest": [6, 7, 8, 9],
      "plains": [5, 6, 7, 8, 9],
      "delta": [5, 6, 7, 8],
      "california": [5, 6, 7, 8, 9]
    },
    "heatTolerance": "medium",
    "droughtTolerance": "low",
    "frostTolerance": "low",
    "windows": {
      "piedmont": {
        "plant": ["04-15", "05-20"],
        "harvest": ["08-25", "10-31"]
      }
    },
    "residue": "high",
    "organicMatterNotes": "Large stalk residue; slow to break down, good soil cover when left on the surface.",
    "sensitiveStages": "Most sensitive to drought and heat at silking and pollination (about July in the Piedmont).",
    "pestNotes": ["Rotation breaks corn rootworm and residue-borne leaf diseases (gray leaf spot, northern corn leaf blight).", "Corn residue carries the head-scab (Fusarium) fungus that also infects wheat; plan wheat varieties and residue management after corn."],
    "marketNotes": "North Carolina's livestock and poultry industries buy more feed grain than the state grows, so there is steady local demand from feed mills and ethanol plants.",
    "marketScore": 72,
    "citations": ["https://www.fao.org/4/s2022e/s2022e02.htm", "https://www.fao.org/4/x0490e/x0490e0e.htm", "https://corn.ces.ncsu.edu/corn-production-information/management-for-late-planted-corn", "https://content.ces.ncsu.edu/north-carolina-organic-commodities-production-guide/chapter-4-crop-production-management-organic-wheat-and-small-grains", "https://www.ams.usda.gov/market-news"],
    "estimates": ["marketScore", "windows", "marketScoreByRegion for the US, temperate and Chinese regions (our own judgement, not a USDA statistic)"],
    "marketScoreByRegion": {
      "cornbelt": 82,
      "plains": 70,
      "delta": 66,
      "southeast": 66,
      "california": 55,
      "temperate": 70,
      "north-china-plain": 74,
      "northeast-china": 76,
      "loess-plateau": 66,
      "yangtze": 60
    }
  },
  "soybean": {
    "label": "soybean",
    "display": "soybean",
    "name": "Soybean (full season)",
    "kind": "cash",
    "family": "legume",
    "lifecycle": "summer annual",
    "waterNeedMm": [450, 700],
    "rootDepthM": [0.6, 1.3],
    "rootDepth": "medium",
    "nitrogenFixing": true,
    "nitrogenFixedKgHa": [20, 45],
    "nitrogenScavengedKgHa": [0, 0],
    "nitrogenDemand": "none",
    "coverMonths": {
      "piedmont": [6, 7, 8, 9],
      "plains": [6, 7, 8, 9],
      "delta": [6, 7, 8, 9]
    },
    "heatTolerance": "medium",
    "droughtTolerance": "medium",
    "frostTolerance": "low",
    "windows": {
      "piedmont": {
        "plant": ["04-20", "05-20"],
        "harvest": ["09-25", "11-15"]
      }
    },
    "residue": "low",
    "organicMatterNotes": "Little, fragile residue that breaks down fast; leaves soil exposed after harvest unless a cover crop follows.",
    "sensitiveStages": "Pod fill (August) is the most water-sensitive stage.",
    "pestNotes": ["Soybean cyst nematode builds up in long-term soybean systems; a nematode assay is the only way to track it.", "Soybeans yield about 5 bu/acre more after corn than after soybeans in NC State long-term studies (continuous soybean penalty 4-5 bu/acre)."],
    "marketNotes": "Strong export and crush demand through East Coast ports and NC crushers.",
    "marketScore": 74,
    "citations": ["https://www.fao.org/4/s2022e/s2022e02.htm", "https://www.fao.org/4/x0490e/x0490e0e.htm", "https://content.ces.ncsu.edu/north-carolina-soybean-production-guide/soybean-planting-decisions", "https://content.ces.ncsu.edu/north-carolina-soybean-production-guide/rotational-considerations", "https://content.ces.ncsu.edu/north-carolina-soybean-production-guide/8-soybean-nematode-management"],
    "estimates": ["nitrogenFixedKgHa (net credit to the next crop, not total fixation)", "marketScore", "harvest window", "marketScoreByRegion for the US, temperate and Chinese regions (our own judgement, not a USDA statistic)"],
    "marketScoreByRegion": {
      "cornbelt": 80,
      "plains": 68,
      "delta": 78,
      "southeast": 66,
      "temperate": 72,
      "north-china-plain": 60,
      "northeast-china": 68,
      "loess-plateau": 55,
      "yangtze": 58
    }
  },
  "wheat": {
    "label": "wheat",
    "display": "wheat",
    "name": "Winter wheat (soft red)",
    "kind": "cash",
    "family": "grass",
    "lifecycle": "winter annual",
    "waterNeedMm": [450, 650],
    "rootDepthM": [1.5, 1.8],
    "rootDepth": "deep",
    "nitrogenFixing": false,
    "nitrogenFixedKgHa": [0, 0],
    "nitrogenScavengedKgHa": [20, 40],
    "nitrogenDemand": "medium",
    "coverMonths": {
      "piedmont": [11, 12, 1, 2, 3, 4, 5],
      "midwest": [11, 12, 1, 2, 3, 4, 5, 6],
      "plains": [10, 11, 12, 1, 2, 3, 4, 5, 6],
      "california": [11, 12, 1, 2, 3, 4, 5]
    },
    "heatTolerance": "low",
    "droughtTolerance": "medium",
    "frostTolerance": "high",
    "windows": {
      "piedmont": {
        "plant": ["10-15", "11-15"],
        "harvest": ["06-01", "06-25"]
      }
    },
    "residue": "medium",
    "organicMatterNotes": "Straw residue and a winter-long root system protect soil through the wet season.",
    "sensitiveStages": "Freeze at heading and wet weather at flowering (head scab) are the main risks.",
    "pestNotes": ["Hessian fly pupae oversummer in wheat stubble: avoid planting wheat into or near old wheat stubble, and plant on or after the recommended date.", "Planting too early raises risk of powdery mildew, Hessian fly, aphids and barley yellow dwarf virus.", "No-till wheat right behind double-crop soybeans has higher Septoria nodorum blotch risk."],
    "marketNotes": "Sold to regional flour mills and feed buyers; also frees the field in June for a double-crop soybean.",
    "marketScore": 60,
    "citations": ["https://www.fao.org/4/s2022e/s2022e02.htm", "https://www.fao.org/4/x0490e/x0490e0e.htm", "https://content.ces.ncsu.edu/north-carolina-organic-commodities-production-guide/chapter-4-crop-production-management-organic-wheat-and-small-grains"],
    "estimates": ["nitrogenScavengedKgHa", "marketScore", "windows (Piedmont dates; the NC planting map is set 7 days before the 50% first-freeze date)", "marketScoreByRegion for the US, temperate and Chinese regions (our own judgement, not a USDA statistic)"],
    "marketScoreByRegion": {
      "plains": 76,
      "cornbelt": 55,
      "delta": 58,
      "southeast": 55,
      "california": 58,
      "temperate": 62,
      "north-china-plain": 78,
      "northeast-china": 50,
      "loess-plateau": 66,
      "yangtze": 70
    }
  },
  "soybean-dc": {
    "label": "double-crop soybean",
    "display": "double-crop soybean",
    "name": "Double-crop soybean (after wheat)",
    "kind": "cash",
    "family": "legume",
    "lifecycle": "summer annual",
    "waterNeedMm": [350, 550],
    "rootDepthM": [0.6, 1.1],
    "rootDepth": "medium",
    "nitrogenFixing": true,
    "nitrogenFixedKgHa": [15, 35],
    "nitrogenScavengedKgHa": [0, 0],
    "nitrogenDemand": "none",
    "coverMonths": {
      "piedmont": [7, 8, 9, 10],
      "midwest": [8, 9, 10],
      "plains": [8, 9, 10]
    },
    "heatTolerance": "medium",
    "droughtTolerance": "low",
    "frostTolerance": "low",
    "windows": {
      "piedmont": {
        "plant": ["06-05", "06-30"],
        "harvest": ["10-25", "11-30"]
      }
    },
    "residue": "low",
    "organicMatterNotes": "Planted into wheat straw, so the field keeps residue cover through summer.",
    "sensitiveStages": "Emergence in hot, dry late June soil is the weak point: a June dry spell can ruin the stand. An early fall frost can catch late pods.",
    "pestNotes": ["Same nematode and disease issues as full-season soybean.", "No-till double-crop soybean in the wheat sequence helped Hessian fly become a major pest in NC; manage wheat stubble."],
    "marketNotes": "Same soybean market; yields are usually lower than full-season soybean, but two crops are sold in one year.",
    "marketScore": 66,
    "citations": ["https://www.fao.org/4/s2022e/s2022e02.htm", "https://content.ces.ncsu.edu/north-carolina-organic-commodities-production-guide/chapter-4-crop-production-management-organic-wheat-and-small-grains", "https://content.ces.ncsu.edu/north-carolina-soybean-production-guide/soybean-planting-decisions"],
    "estimates": ["waterNeedMm (shorter season than FAO's full-season 450-700 mm)", "nitrogenFixedKgHa", "marketScore", "windows", "marketScoreByRegion for the US, temperate and Chinese regions (our own judgement, not a USDA statistic)"],
    "marketScoreByRegion": {
      "delta": 68,
      "southeast": 64,
      "plains": 62,
      "north-china-plain": 60,
      "yangtze": 58
    }
  },
  "sorghum": {
    "label": "grain sorghum",
    "display": "grain sorghum",
    "name": "Grain sorghum",
    "kind": "cash",
    "family": "grass",
    "lifecycle": "summer annual",
    "waterNeedMm": [450, 650],
    "rootDepthM": [1.0, 2.0],
    "rootDepth": "deep",
    "nitrogenFixing": false,
    "nitrogenFixedKgHa": [0, 0],
    "nitrogenScavengedKgHa": [0, 0],
    "nitrogenDemand": "medium",
    "coverMonths": {
      "piedmont": [6, 7, 8, 9],
      "tropics": [6, 7, 8, 9, 10, 11],
      "midwest": [6, 7, 8, 9],
      "plains": [7, 8, 9],
      "delta": [5, 6, 7, 8],
      "california": [6, 7, 8, 9]
    },
    "heatTolerance": "high",
    "droughtTolerance": "high",
    "frostTolerance": "low",
    "windows": {
      "piedmont": {
        "plant": ["05-01", "06-20"],
        "harvest": ["09-01", "10-31"]
      },
      "tropics": {
        "plant": ["05-15", "06-30"],
        "harvest": ["11-01", "12-31"]
      }
    },
    "residue": "high",
    "organicMatterNotes": "Large, fibrous residue and deep roots.",
    "sensitiveStages": "Can pause growth through a dry spell and resume when rain returns ('drought dormancy').",
    "pestNotes": ["Sugarcane aphid and anthracnose are the main NC sorghum concerns; scout weekly from boot stage.", "A grass like corn, so it breaks fewer grass-crop pest cycles than a legume would; birds can damage grain."],
    "marketNotes": "Thinner market than corn in NC: usually sold to feed mills, often priced below corn. In Honduras (maicillo) it is a household food and feed grain.",
    "marketScore": 46,
    "citations": ["https://www.fao.org/4/s2022e/s2022e02.htm", "https://www.fao.org/4/x0490e/x0490e0e.htm", "https://cals.ncsu.edu/agricultural-and-resource-economics/wp-content/uploads/sites/46/2024/12/Sorghum-2025.pdf", "https://officialvarietytesting.ces.ncsu.edu/2-year-doublecrop-sorghum-2018-19", "https://gaez.fao.org/"],
    "estimates": ["marketScore", "windows", "Honduras cover months (photoperiod-sensitive landraces mature in November-December)", "marketScoreByRegion for the US, temperate and Chinese regions (our own judgement, not a USDA statistic)"],
    "marketScoreByRegion": {
      "choluteca": 55,
      "dry-corridor": 55,
      "tropical": 55,
      "plains": 62,
      "southeast": 44,
      "delta": 52,
      "california": 40,
      "cornbelt": 40,
      "temperate": 48
    }
  },
  "cereal-rye": {
    "label": "cereal rye (cover)",
    "display": "cereal rye",
    "name": "Cereal rye (cover crop)",
    "kind": "cover",
    "family": "grass",
    "lifecycle": "winter annual",
    "waterNeedMm": [100, 200],
    "rootDepthM": [0.9, 1.5],
    "rootDepth": "deep",
    "nitrogenFixing": false,
    "nitrogenFixedKgHa": [0, 0],
    "nitrogenScavengedKgHa": [28, 56],
    "nitrogenDemand": "none",
    "coverMonths": {
      "piedmont": [11, 12, 1, 2, 3, 4]
    },
    "heatTolerance": "low",
    "droughtTolerance": "medium",
    "frostTolerance": "high",
    "windows": {
      "piedmont": {
        "plant": ["09-20", "11-30"],
        "harvest": ["03-25", "04-25"]
      }
    },
    "residue": "very-high",
    "organicMatterNotes": "Up to 10,000 lb dry matter per acre (3,000-4,000 lb is typical); fibrous roots hold soil and long-lasting residue keeps soil moist under no-till.",
    "sensitiveStages": "Very winter-hardy: germinates at 34 F and grows above 38 F.",
    "pestNotes": ["Rarely has serious insect or disease problems and can reduce root-knot nematodes in the South; does not host soybean cyst nematode.", "Allelopathic: suppresses weeds, but wait 3-4 weeks before planting small-seeded crops.", "Burning down rye right before corn can push armyworms into the corn; kill at least 10 days before planting corn."],
    "marketNotes": "A cost (seed and planting), not a cash crop; can be grazed or baled. NRCS EQIP cost-share is often available.",
    "marketScore": 0,
    "citations": ["https://www.sare.org/publications/managing-cover-crops-profitably/nonlegume-cover-crops/cereal-rye/", "https://plants.sc.egov.usda.gov/DocumentLibrary/plantguide/pdf/pg_seca6.pdf", "https://content.ces.ncsu.edu/north-carolina-soybean-production-guide/rotational-considerations"],
    "estimates": ["waterNeedMm (spring soil-water use before termination)", "rootDepthM"]
  },
  "crimson-clover": {
    "label": "crimson clover (cover)",
    "display": "crimson clover",
    "name": "Crimson clover (cover crop)",
    "kind": "cover",
    "family": "legume",
    "lifecycle": "winter annual",
    "waterNeedMm": [100, 180],
    "rootDepthM": [0.3, 0.9],
    "rootDepth": "shallow",
    "nitrogenFixing": true,
    "nitrogenFixedKgHa": [78, 168],
    "nitrogenScavengedKgHa": [0, 0],
    "nitrogenDemand": "none",
    "coverMonths": {
      "piedmont": [11, 12, 1, 2, 3, 4]
    },
    "heatTolerance": "low",
    "droughtTolerance": "low",
    "frostTolerance": "medium",
    "windows": {
      "piedmont": {
        "plant": ["09-01", "10-15"],
        "harvest": ["04-15", "05-05"]
      }
    },
    "residue": "medium",
    "organicMatterNotes": "3,500-5,500 lb dry matter per acre in the Southeast; residue breaks down quickly and releases N to the next crop.",
    "sensitiveStages": "Needs seeding 6-8 weeks before first frost; dry fall soil often hinders establishment in the South.",
    "pestNotes": ["Secondary host of corn earworm / cotton bollworm (Heliothis) and harbours flower thrips and tarnished plant bug.", "After termination, Pythium and Rhizoctonia can attack seedlings: wait 2-3 weeks before planting.", "Does not significantly raise southern corn rootworm risk in no-till corn."],
    "marketNotes": "A cost, not a cash crop; replaces part of the corn N fertilizer bill (70-150 lb N/acre in Southern systems). Good grazing.",
    "marketScore": 0,
    "citations": ["https://www.sare.org/publications/managing-cover-crops-profitably/legume-cover-crops/crimson-clover/", "https://plants.sc.egov.usda.gov/DocumentLibrary/plantguide/pdf/pg_trin3.pdf"],
    "estimates": ["waterNeedMm", "rootDepthM", "windows (Piedmont dates from the 6-8 weeks before first frost rule)"]
  },
  "hairy-vetch": {
    "label": "hairy vetch (cover)",
    "display": "hairy vetch",
    "name": "Hairy vetch (cover crop)",
    "kind": "cover",
    "family": "legume",
    "lifecycle": "winter annual",
    "waterNeedMm": [100, 200],
    "rootDepthM": [0.5, 1.0],
    "rootDepth": "medium",
    "nitrogenFixing": true,
    "nitrogenFixedKgHa": [45, 200],
    "nitrogenScavengedKgHa": [0, 0],
    "nitrogenDemand": "none",
    "coverMonths": {
      "piedmont": [12, 1, 2, 3, 4],
      "midwest": [10, 11, 12, 1, 2, 3, 4, 5],
      "plains": [11, 12, 1, 2, 3, 4]
    },
    "heatTolerance": "low",
    "droughtTolerance": "medium",
    "frostTolerance": "high",
    "windows": {
      "piedmont": {
        "plant": ["09-15", "10-31"],
        "harvest": ["04-20", "05-10"]
      }
    },
    "residue": "medium",
    "organicMatterNotes": "Often replaces up to about 100 lb N/acre; slow fall growth, most biomass in April.",
    "sensitiveStages": "Hardy into Zone 4; plant 30-45 days before killing frost.",
    "pestNotes": ["Can increase soybean cyst and root-knot nematodes: a poor choice before soybean.", "10-20% hard seed can stay dormant for years and contaminate later small-grain harvests.", "Hosts cutworms and southern corn rootworm in no-till corn, but also lady beetles and pirate bugs."],
    "marketNotes": "A cost, not a cash crop; seed is more expensive than clover.",
    "marketScore": 0,
    "citations": ["https://www.sare.org/publications/managing-cover-crops-profitably/legume-cover-crops/hairy-vetch/", "https://plants.sc.egov.usda.gov/DocumentLibrary/plantguide/pdf/pg_vivi.pdf"],
    "estimates": ["waterNeedMm", "rootDepthM", "windows"]
  },
  "hay": {
    "label": "hay (fescue/orchardgrass)",
    "display": "hay",
    "name": "Tall fescue / orchardgrass hay",
    "kind": "forage",
    "family": "grass",
    "lifecycle": "perennial",
    "waterNeedMm": [600, 900],
    "rootDepthM": [0.5, 1.5],
    "rootDepth": "medium",
    "nitrogenFixing": false,
    "nitrogenFixedKgHa": [0, 0],
    "nitrogenScavengedKgHa": [0, 0],
    "nitrogenDemand": "medium",
    "coverMonths": {
      "piedmont": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    },
    "heatTolerance": "low",
    "droughtTolerance": "medium",
    "frostTolerance": "high",
    "windows": {
      "piedmont": {
        "plant": ["09-01", "10-15"],
        "harvest": ["05-01", "10-31"]
      }
    },
    "residue": "very-high",
    "organicMatterNotes": "Year-round cover and a dense, untilled root system: the strongest soil-building option in the table.",
    "sensitiveStages": "Cool-season grasses slow down in hot, dry summers ('summer slump'); tall fescue handles it better than orchardgrass.",
    "pestNotes": ["A multi-year perennial break interrupts annual-crop weed, insect and disease cycles.", "Choose novel-endophyte tall fescue for livestock (toxic endophyte causes fescue toxicosis)."],
    "marketNotes": "Sold as hay to local cattle and horse owners, or fed on the farm; needs livestock or a hay buyer nearby.",
    "marketScore": 52,
    "citations": ["https://content.ces.ncsu.edu/planting-guide-for-forage-crops-in-north-carolina", "https://content.ces.ncsu.edu/forages-and-forage-utilization-in-north-carolina", "https://www.fao.org/4/x0490e/x0490e0e.htm", "https://www.sare.org/publications/managing-cover-crops-profitably/crop-rotation-with-cover-crops/"],
    "estimates": ["waterNeedMm (year-round grass; not in FAO Table 5)", "marketScore", "marketScoreByRegion for the US, temperate and Chinese regions (our own judgement, not a USDA statistic)"],
    "marketScoreByRegion": {
      "plains": 50
    }
  },
  "alfalfa": {
    "label": "alfalfa (hay)",
    "display": "alfalfa",
    "name": "Alfalfa hay",
    "kind": "forage",
    "family": "legume",
    "lifecycle": "perennial",
    "waterNeedMm": [800, 1600],
    "rootDepthM": [1.0, 2.0],
    "rootDepth": "deep",
    "nitrogenFixing": true,
    "nitrogenFixedKgHa": [90, 170],
    "nitrogenScavengedKgHa": [0, 0],
    "nitrogenDemand": "none",
    "coverMonths": {
      "piedmont": [3, 4, 5, 6, 7, 8, 9, 10, 11],
      "midwest": [4, 5, 6, 7, 8, 9, 10],
      "plains": [4, 5, 6, 7, 8, 9, 10],
      "california": [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
    },
    "heatTolerance": "medium",
    "droughtTolerance": "high",
    "frostTolerance": "high",
    "windows": {
      "piedmont": {
        "plant": ["08-25", "10-01"],
        "harvest": ["04-20", "10-15"]
      }
    },
    "residue": "high",
    "organicMatterNotes": "Deep taproots and several years without tillage; leaves N for the next corn crop.",
    "sensitiveStages": "Needs well-drained soil, pH near 6.5-7 and extra boron.",
    "pestNotes": ["Alfalfa weevil (spring) and potato leafhopper (summer) need scouting.", "A perennial break for annual-crop pests."],
    "marketNotes": "Premium horse and dairy hay market, but establishment is costly and Piedmont clay soils often drain poorly.",
    "marketScore": 58,
    "citations": ["https://www.fao.org/4/s2022e/s2022e02.htm", "https://www.fao.org/4/x0490e/x0490e0e.htm", "https://content.ces.ncsu.edu/forages-and-forage-utilization-in-north-carolina", "https://content.ces.ncsu.edu/planting-guide-for-forage-crops-in-north-carolina"],
    "estimates": ["nitrogenFixedKgHa (credit to the following crop)", "marketScore", "windows", "marketScoreByRegion for the US, temperate and Chinese regions (our own judgement, not a USDA statistic)"],
    "marketScoreByRegion": {
      "california": 74,
      "cornbelt": 62,
      "plains": 60
    }
  },
  "cotton": {
    "label": "cotton",
    "display": "cotton",
    "name": "Cotton",
    "kind": "cash",
    "family": "mallow",
    "lifecycle": "summer annual",
    "waterNeedMm": [700, 1300],
    "rootDepthM": [1.0, 1.7],
    "rootDepth": "deep",
    "nitrogenFixing": false,
    "nitrogenFixedKgHa": [0, 0],
    "nitrogenScavengedKgHa": [0, 0],
    "nitrogenDemand": "medium",
    "coverMonths": {
      "piedmont": [6, 7, 8, 9, 10],
      "plains": [7, 8, 9, 10],
      "delta": [6, 7, 8, 9, 10],
      "california": [6, 7, 8, 9, 10]
    },
    "heatTolerance": "high",
    "droughtTolerance": "medium",
    "frostTolerance": "low",
    "windows": {
      "piedmont": {
        "plant": ["04-25", "05-25"],
        "harvest": ["10-01", "11-30"]
      }
    },
    "residue": "low",
    "organicMatterNotes": "Little residue; soil is bare from harvest to spring unless a cover crop is planted.",
    "sensitiveStages": "Needs a long, hot season; the Piedmont is near its northern edge.",
    "pestNotes": ["Corn earworm is also the cotton bollworm, so corn and clover can feed bollworm populations."],
    "marketNotes": "Few gins near the Charlotte area; mostly grown in the NC Coastal Plain. In the Southeast, the Mississippi Delta, California and Texas the gin and buyer network is much denser.",
    "marketScore": 35,
    "citations": ["https://www.fao.org/4/s2022e/s2022e02.htm", "https://www.fao.org/4/x0490e/x0490e0e.htm"],
    "estimates": ["marketScore", "windows", "marketScoreByRegion for the US, temperate and Chinese regions (our own judgement, not a USDA statistic)"],
    "marketScoreByRegion": {
      "southeast": 62,
      "delta": 62,
      "plains": 56,
      "california": 55,
      "temperate": 40,
      "north-china-plain": 50
    }
  },
  "maize": {
    "label": "maize",
    "display": "maize",
    "name": "Maize (primera season)",
    "kind": "cash",
    "family": "grass",
    "lifecycle": "summer annual",
    "waterNeedMm": [500, 800],
    "rootDepthM": [1.0, 1.7],
    "rootDepth": "deep",
    "nitrogenFixing": false,
    "nitrogenFixedKgHa": [0, 0],
    "nitrogenScavengedKgHa": [0, 0],
    "nitrogenDemand": "high",
    "coverMonths": {
      "tropics": [6, 7, 8, 9]
    },
    "heatTolerance": "medium",
    "droughtTolerance": "low",
    "frostTolerance": "low",
    "windows": {
      "tropics": {
        "plant": ["05-10", "06-15"],
        "harvest": ["08-20", "09-30"]
      }
    },
    "residue": "high",
    "organicMatterNotes": "Stover is often grazed or burned, which removes most of its soil benefit.",
    "sensitiveStages": "The canicula (mid-summer dry spell, July-August) can hit flowering of primera maize.",
    "pestNotes": ["Fall armyworm and tar spot are the main maize pests in Central America; continuous maize keeps them in the field."],
    "marketNotes": "Staple food grain (tortillas), eaten at home and sold locally; food security matters more than price.",
    "marketScore": 68,
    "citations": ["https://www.fao.org/4/s2022e/s2022e02.htm", "https://www.fao.org/4/x0490e/x0490e0e.htm", "https://gaez.fao.org/"],
    "estimates": ["marketScore", "windows", "pestNotes (general regional knowledge, not from the cited pages)"]
  },
  "beans": {
    "label": "beans",
    "display": "beans",
    "name": "Common bean (frijol, postrera season)",
    "kind": "cash",
    "family": "legume",
    "lifecycle": "summer annual",
    "waterNeedMm": [300, 500],
    "rootDepthM": [0.6, 0.9],
    "rootDepth": "shallow",
    "nitrogenFixing": true,
    "nitrogenFixedKgHa": [10, 40],
    "nitrogenScavengedKgHa": [0, 0],
    "nitrogenDemand": "low",
    "coverMonths": {
      "tropics": [10, 11]
    },
    "heatTolerance": "low",
    "droughtTolerance": "low",
    "frostTolerance": "low",
    "windows": {
      "tropics": {
        "plant": ["09-01", "09-30"],
        "harvest": ["11-15", "12-20"]
      }
    },
    "residue": "low",
    "organicMatterNotes": "Small residue.",
    "sensitiveStages": "Flowers drop in heat above about 30 C; postrera beans rely on September-October rain.",
    "pestNotes": ["Bean golden mosaic virus (whitefly) and web blight in wet years."],
    "marketNotes": "Staple food and a cash crop sold in local markets.",
    "marketScore": 72,
    "citations": ["https://www.fao.org/4/s2022e/s2022e02.htm", "https://www.fao.org/4/x0490e/x0490e0e.htm", "https://gaez.fao.org/"],
    "estimates": ["nitrogenFixedKgHa", "marketScore", "windows", "pestNotes (general regional knowledge)"]
  },
  "velvet-bean": {
    "label": "velvet bean (mucuna cover)",
    "display": "velvet bean",
    "name": "Velvet bean (Mucuna pruriens), relay cover crop",
    "kind": "cover",
    "family": "legume",
    "lifecycle": "annual (relay-sown into maize)",
    "waterNeedMm": [400, 700],
    "rootDepthM": [0.8, 1.5],
    "rootDepth": "deep",
    "nitrogenFixing": true,
    "nitrogenFixedKgHa": [100, 200],
    "nitrogenScavengedKgHa": [0, 0],
    "nitrogenDemand": "none",
    "coverMonths": {
      "tropics": [10, 11, 12, 1, 2, 3, 4, 5]
    },
    "heatTolerance": "high",
    "droughtTolerance": "medium",
    "frostTolerance": "low",
    "windows": {
      "tropics": {
        "plant": ["07-01", "08-15"],
        "harvest": ["04-15", "05-15"]
      }
    },
    "residue": "very-high",
    "organicMatterNotes": "A thick vine mat and mulch ('abonera'): in northern Honduras, continuous maize-mucuna fields had higher organic matter, infiltration and porosity, and about double the maize yield of fields without it.",
    "sensitiveStages": "Relay-sown into standing maize; the mulch is slashed before the next maize is planted.",
    "pestNotes": ["The mulch smothers weeds, which cuts weeding labour.", "Seeds contain L-dopa and are not safe to eat or feed without processing."],
    "marketNotes": "No cash market; the payoff is higher and steadier maize yields and less fertilizer and weeding.",
    "marketScore": 15,
    "citations": ["https://idrc-crdi.ca/en/books/cover-crops-hillside-agriculture-farmer-innovation-mucuna", "https://agritrop.cirad.fr/482255/", "https://ideas.repec.org/p/ags/cimmew/7676.html", "https://gaez.fao.org/"],
    "estimates": ["waterNeedMm (not in FAO Table 5)", "rootDepthM", "nitrogenFixedKgHa", "coverMonths and windows for the drier Choluteca climate (the system was documented on the humid Atlantic coast)"],
    "titleName": "velvet bean (mucuna)"
  },
  "rice": {
    "label": "rice",
    "display": "rice",
    "name": "Rice (flooded paddy)",
    "kind": "cash",
    "family": "grass",
    "lifecycle": "summer annual",
    "waterNeedMm": [900, 2250],
    "rootDepthM": [0.5, 1.0],
    "rootDepth": "shallow",
    "nitrogenFixing": false,
    "nitrogenFixedKgHa": [0, 0],
    "nitrogenScavengedKgHa": [0, 0],
    "nitrogenDemand": "high",
    "coverMonths": {
      "delta": [5, 6, 7, 8, 9],
      "california": [5, 6, 7, 8, 9]
    },
    "heatTolerance": "medium",
    "droughtTolerance": "low",
    "frostTolerance": "low",
    "windows": {},
    "residue": "medium",
    "organicMatterNotes": "Rice straw is bulky and breaks down slowly; it is often burned, baled or flooded over winter, which decides how much returns to the soil.",
    "sensitiveStages": "Needs standing water through most of the season; draining at flowering costs yield.",
    "pestNotes": ["Weedy (red) rice and blast and sheath-blight diseases build up in rice-after-rice: a rotation with soybean breaks those cycles.", "Flooded rice is a large source of methane, which these scores do not count."],
    "marketNotes": "Sold to a local mill: growing rice only makes sense near a mill and a reliable water supply.",
    "marketScore": 55,
    "marketScoreByRegion": {
      "delta": 72,
      "california": 64,
      "yangtze": 78,
      "northeast-china": 72
    },
    "citations": ["https://www.fao.org/4/s2022e/s2022e02.htm", "https://www.fao.org/4/Y5682e/y5682e09.htm", "https://www.fao.org/4/x0490e/x0490e0e.htm"],
    "estimates": ["waterNeedMm is the FAO Rice Conference total for irrigated rice (900-2,250 mm a season, percolation and land preparation included); FAO Table 5 lists rice (paddy) at 450-700 mm of crop water use alone", "rootDepthM", "marketScore and marketScoreByRegion (our own judgement)", "pestNotes (general regional knowledge, not from the cited pages)"],
    "evidenceLines": [
      {
        "text": "Irrigated rice needs about 900-2,250 mm of water a season once percolation and land preparation are counted, against 400-600 mm for other cereals (FAO).",
        "url": "https://www.fao.org/4/Y5682e/y5682e09.htm"
      }
    ]
  },
  "corn-silage": {
    "label": "corn silage",
    "display": "corn silage",
    "name": "Corn silage",
    "kind": "forage",
    "family": "grass",
    "lifecycle": "summer annual",
    "waterNeedMm": [500, 800],
    "rootDepthM": [1.0, 1.7],
    "rootDepth": "deep",
    "nitrogenFixing": false,
    "nitrogenFixedKgHa": [0, 0],
    "nitrogenScavengedKgHa": [0, 0],
    "nitrogenDemand": "high",
    "coverMonths": {
      "piedmont": [5, 6, 7, 8],
      "southeast": [4, 5, 6],
      "midwest": [6, 7, 8],
      "plains": [5, 6, 7, 8],
      "california": [6, 7, 8, 9],
      "tropics": [6, 7, 8]
    },
    "heatTolerance": "medium",
    "droughtTolerance": "low",
    "frostTolerance": "low",
    "windows": {},
    "residue": "low",
    "organicMatterNotes": "The whole plant is chopped and removed, so little residue returns to the soil: manure or a winter cover crop is what keeps organic matter up.",
    "sensitiveStages": "Same as grain corn: drought and heat at silking cost the most.",
    "pestNotes": ["Same corn rootworm and leaf-disease cycles as grain corn."],
    "marketNotes": "Sold to a dairy or feedlot or fed on the farm; it is bulky and heavy, so buyers are close by.",
    "marketScore": 55,
    "marketScoreByRegion": {
      "california": 72,
      "cornbelt": 55,
      "piedmont": 60
    },
    "evidenceLines": [
      {
        "text": "Corn silage uses about the same seasonal water as grain corn, 500-800 mm (FAO's value for maize; silage is cut a few weeks earlier, so use is a little lower).",
        "url": "https://www.fao.org/4/s2022e/s2022e02.htm"
      }
    ],
    "citations": ["https://www.fao.org/4/s2022e/s2022e02.htm", "https://www.fao.org/4/x0490e/x0490e0e.htm"],
    "estimates": ["waterNeedMm (FAO's maize value; silage is cut a few weeks before grain maturity, so its real use is a little lower)", "cover months", "marketScore and marketScoreByRegion (our own judgement)"]
  },
  "wheat-forage": {
    "label": "winter wheat forage",
    "display": "winter wheat forage",
    "name": "Winter wheat cut for forage silage",
    "kind": "forage",
    "family": "grass",
    "lifecycle": "winter annual",
    "waterNeedMm": [300, 450],
    "rootDepthM": [0.8, 1.5],
    "rootDepth": "medium",
    "nitrogenFixing": false,
    "nitrogenFixedKgHa": [0, 0],
    "nitrogenScavengedKgHa": [20, 40],
    "nitrogenDemand": "medium",
    "coverMonths": {
      "piedmont": [11, 12, 1, 2, 3, 4],
      "southeast": [11, 12, 1, 2, 3, 4],
      "midwest": [11, 12, 1, 2, 3, 4],
      "plains": [11, 12, 1, 2, 3, 4],
      "california": [11, 12, 1, 2, 3],
      "tropics": [11, 12, 1, 2, 3]
    },
    "heatTolerance": "low",
    "droughtTolerance": "medium",
    "frostTolerance": "high",
    "windows": {},
    "residue": "low",
    "organicMatterNotes": "Cut for silage in spring, so only stubble and roots stay in the field; it still holds the soil all winter.",
    "sensitiveStages": "Cut at boot to soft dough for the best feed value, which in the Central Valley is March to April.",
    "pestNotes": ["Same winter-grain disease and aphid concerns as grain wheat."],
    "marketNotes": "Sold to a dairy as silage or fed on the farm; it fits ahead of a corn silage crop.",
    "marketScore": 55,
    "marketScoreByRegion": {
      "california": 68
    },
    "evidenceLines": [
      {
        "text": "Winter wheat needs 450-650 mm of water over a full season (FAO); cut for forage in spring it uses less.",
        "url": "https://www.fao.org/4/s2022e/s2022e02.htm"
      }
    ],
    "citations": ["https://www.fao.org/4/s2022e/s2022e02.htm", "https://www.fao.org/4/x0490e/x0490e0e.htm"],
    "estimates": ["waterNeedMm (about two thirds of FAO's 450-650 mm for a full season, because it is cut before grain fill)", "rootDepthM", "cover months", "marketScore and marketScoreByRegion (our own judgement)"]
  },
  "red-clover": {
    "label": "red clover (cover)",
    "display": "red clover",
    "name": "Red clover (cover crop)",
    "kind": "cover",
    "family": "legume",
    "lifecycle": "winter annual (as a cover: a short-lived perennial)",
    "waterNeedMm": [120, 200],
    "rootDepthM": [0.6, 1.2],
    "rootDepth": "medium",
    "nitrogenFixing": true,
    "nitrogenFixedKgHa": [78, 168],
    "nitrogenScavengedKgHa": [0, 0],
    "nitrogenDemand": "none",
    "coverMonths": {
      "piedmont": [9, 10, 11, 12, 1, 2, 3, 4, 5],
      "southeast": [9, 10, 11, 12, 1, 2, 3, 4, 5],
      "midwest": [9, 10, 11, 12, 1, 2, 3, 4, 5],
      "plains": [9, 10, 11, 12, 1, 2, 3, 4],
      "california": [10, 11, 12, 1, 2, 3, 4],
      "tropics": [10, 11, 12, 1, 2, 3, 4]
    },
    "heatTolerance": "medium",
    "droughtTolerance": "medium",
    "frostTolerance": "high",
    "windows": {},
    "residue": "medium",
    "organicMatterNotes": "2 to 4 tons of dry matter per acre from a full-season overwintered stand (SARE); the residue breaks down quickly and releases nitrogen to the next crop.",
    "sensitiveStages": "Frost-seeded into winter grain in late winter, or drilled in August after wheat; kill it completely before soybeans or dry beans.",
    "pestNotes": ["Bud blight can pass to soybeans through volunteer clover, so kill it completely before soybean.", "Root rots and foliar diseases usually kill medium red clover in its second year."],
    "marketNotes": "A cost, not a cash crop; SARE gives a first-year nitrogen credit of about 90 lb N/acre for the corn that follows.",
    "marketScore": 0,
    "citations": ["https://www.sare.org/publications/managing-cover-crops-profitably/legume-cover-crops/red-clover/"],
    "estimates": ["waterNeedMm", "rootDepthM", "cover months (Michigan trial in the SARE guide: drilled in August after wheat, killed by mid-May)"]
  }
};

export const ALIASES: Record<string, string> = {
  "corn": "corn",
  "corn for grain": "corn",
  "sweet corn": "corn",
  "pop or orn corn": "corn",
  "dbl crop winwht/corn": "corn",
  "soybean": "soybean",
  "soybeans": "soybean",
  "full-season soybean": "soybean",
  "wheat": "wheat",
  "winter wheat": "wheat",
  "durum wheat": "wheat",
  "spring wheat": "wheat",
  "triticale": "wheat",
  "double-crop soybean": "soybean-dc",
  "double crop soybean": "soybean-dc",
  "dbl crop winwht/soybeans": "soybean-dc",
  "soybean-dc": "soybean-dc",
  "dc soybean": "soybean-dc",
  "sorghum": "sorghum",
  "grain sorghum": "sorghum",
  "maicillo": "sorghum",
  "rye": "cereal-rye",
  "cereal rye": "cereal-rye",
  "cereal-rye": "cereal-rye",
  "crimson clover": "crimson-clover",
  "crimson-clover": "crimson-clover",
  "clover": "crimson-clover",
  "clover/wildflowers": "crimson-clover",
  "hairy vetch": "hairy-vetch",
  "hairy-vetch": "hairy-vetch",
  "vetch": "hairy-vetch",
  "hay": "hay",
  "other hay/non alfalfa": "hay",
  "other hay": "hay",
  "grassland/pasture": "hay",
  "pasture": "hay",
  "pasture/hay": "hay",
  "alfalfa": "alfalfa",
  "cotton": "cotton",
  "maize": "maize",
  "beans": "beans",
  "dry beans": "beans",
  "frijol": "beans",
  "common bean": "beans",
  "velvet bean": "velvet-bean",
  "velvet-bean": "velvet-bean",
  "mucuna": "velvet-bean",
  "upland cotton": "cotton",
  "pima cotton": "cotton",
  "cotton lint": "cotton",
  "rice": "rice",
  "paddy rice": "rice",
  "paddy": "rice",
  "corn silage": "corn-silage",
  "silage corn": "corn-silage",
  "corn for silage": "corn-silage",
  "winter wheat forage": "wheat-forage",
  "wheat forage": "wheat-forage",
  "wheat silage": "wheat-forage",
  "red clover": "red-clover",
  "red-clover": "red-clover",
  "alfalfa hay": "alfalfa",
  "maize (primera)": "maize",
  "beans (postrera)": "beans",
  "common beans": "beans",
  "sorghum (maicillo)": "sorghum"
};

export const CROP_KEYS = Object.keys(CROPS);

/** The crop row for a key. Throws for an unknown key: callers pass keys from `normalizeCrop`. */
export function crop(key: string): Crop {
  const c = CROPS[key];
  if (!c) throw new Error(`Unknown crop key: ${key}`);
  return c;
}

export function hasCrop(key: string): boolean {
  return key in CROPS;
}

/** The calendar group a region uses for cover months. */
export function calendarGroup(region: Region): CalendarGroup {
  switch (region) {
    case "piedmont":
      return "piedmont";
    case "southeast":
      return "southeast";
    case "delta":
      return "delta";
    case "cornbelt":
    case "temperate":
    case "northeast-china": // one summer crop, sown in May like the Corn Belt
      return "midwest";
    case "plains":
    case "north-china-plain": // winter wheat from October to June, as on the southern Plains
    case "loess-plateau":
      return "plains";
    case "yangtze": // rice in summer, a winter crop after it
      return "delta";
    case "california":
      return "california";
    default:
      return "tropics"; // choluteca, dry-corridor, tropical
  }
}

const FALLBACK: Record<CalendarGroup, CalendarGroup[]> = {
  piedmont: ["piedmont"],
  southeast: ["southeast", "piedmont"],
  delta: ["delta", "southeast", "piedmont"],
  midwest: ["midwest", "plains", "piedmont"],
  plains: ["plains", "midwest", "piedmont"],
  california: ["california", "southeast", "piedmont"],
  tropics: ["tropics", "piedmont"],
};

const wrap = (m: number) => (((m - 1) % 12) + 12) % 12 + 1;

/**
 * Cover months (1-12, season order) of a crop for a region, moved `shift` months later in the year.
 * Falls back to the nearest calendar group, then to any group the crop has.
 */
export function coverMonthsOf(key: string, region: Region, shift = 0): number[] {
  const cm = crop(key).coverMonths;
  const group = calendarGroup(region);
  let months: number[] | undefined;
  for (const g of FALLBACK[group]) {
    months = cm[g];
    if (months) break;
  }
  if (!months) months = Object.values(cm)[0] ?? [];
  const s = Math.round(shift);
  return s === 0 ? [...months] : months.map((m) => wrap(m + s));
}

/** The market score for a crop in a region (0-100). */
export function marketScoreOf(key: string, region: Region): number {
  const c = crop(key);
  return c.marketScoreByRegion?.[region] ?? c.marketScore;
}

/** A crop reference as a contract Source, or null when its publisher is outside the provider enum (NC State, CIMMYT, ...). */
export function referenceSource(url: string): Source | null {
  const ref = REFERENCES[url];
  if (!ref || !ref.provider) return null;
  return { dataset: ref.title, provider: ref.provider, url };
}

/** The best citable (FAO or USDA) source for a crop, preferring the hosts in `prefer`. */
export function cropSource(
  key: string,
  prefer: readonly string[] = ["sare.org", "plants.sc.egov", "fao.org", "ams.usda"],
): Source | null {
  const cites = crop(key).citations;
  for (const host of prefer) {
    for (const url of cites) {
      if (url.includes(host)) {
        const s = referenceSource(url);
        if (s) return s;
      }
    }
  }
  for (const url of cites) {
    const s = referenceSource(url);
    if (s) return s;
  }
  return null;
}

/**
 * Map a CDL name, a pipeline key or free text to a crop key, or null when unknown (developed land, a crop
 * with no row such as peanut, tomato or barley). Maize and corn are one crop with two rows: the Central
 * American maize row in the tropics groups, the corn row everywhere else.
 */
export function normalizeCrop(name: unknown, region: Region = "piedmont"): string | null {
  if (typeof name !== "string") return null;
  const s = name.trim().toLowerCase().replace(/\s+/g, " ");
  if (!s) return null;
  let key: string | null = null;
  if (s in CROPS) key = s;
  else if (s in ALIASES) key = ALIASES[s];
  else {
    for (const [pattern, k] of PATTERNS) {
      if (pattern.test(s)) {
        key = k;
        break;
      }
    }
  }
  if (!key) return null;
  const tropics = calendarGroup(region) === "tropics";
  if (key === "corn" && tropics) return "maize";
  if (key === "maize" && !tropics) return "corn";
  return key;
}

const PATTERNS: [RegExp, string][] = [
  [/dbl crop .*soy/, "soybean-dc"],
  [/double.?crop.*soy/, "soybean-dc"],
  [/sorghum/, "sorghum"],
  [/alfalfa/, "alfalfa"],
  [/\bhay\b|pasture|grass/, "hay"],
  [/forage.*wheat|wheat.*forage/, "wheat-forage"],
  [/wheat/, "wheat"],
  [/soy/, "soybean"],
  [/silage/, "corn-silage"],
  [/maize/, "maize"],
  [/corn/, "corn"],
  [/rye/, "cereal-rye"],
  [/red clover/, "red-clover"],
  [/clover/, "crimson-clover"],
  [/vetch/, "hairy-vetch"],
  [/mucuna|velvet/, "velvet-bean"],
  [/\bbeans?\b|frijol/, "beans"],
  [/cotton/, "cotton"],
  [/\brice\b/, "rice"],
];
