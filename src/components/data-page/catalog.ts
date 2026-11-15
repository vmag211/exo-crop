// The plain-language catalogue behind /data: one entry per dataset the site uses.
//
// Truth rule: dataset names, years, resolution and URLs are NOT written here when a field file
// cites the dataset. registry.ts takes them from the Source objects in data/fields/*.json, so the
// page follows the data when the pipeline rewrites it. The `fallback` on an entry is used only when
// no field file cites that dataset, and each fallback is copied from the repo file named beside it.
// Nothing here is a measurement: `measures` and `use` describe what the pipeline code does.
//
// `live` marks a service the app's server also calls for any point on Earth. Its `note` states a record
// start or a grid size only where the provider documents it (the source URL sits in the comment beside
// each one); where the documentation gives no precision, none is written. The page lists these services
// and never calls them.

import type { Locale } from "@/lib/i18n/locales";
import { makeT } from "@/lib/i18n/translate";

export type DatasetGroup = "nasa" | "usda" | "other";

/** Like the contract's Source, with a free provider so Census sources can be listed too. */
export type DatasetSource = {
  dataset: string;
  provider: string;
  years?: string;
  resolution?: string;
  url: string;
};

/** Where a live service answers: everywhere, the United States only, or one state (Minnesota). */
export type LiveCoverage = "global" | "us" | "minnesota";

/**
 * A public, keyless service the app calls from the server when someone searches for any point on Earth.
 * The /data page lists these in "What we read live, and where it works". The page itself never calls them.
 */
export type LiveInfo = {
  /** The URL the app calls, without a query string. */
  endpoint: string;
  coverage: LiveCoverage;
  /** The provider's own documentation page for that service. */
  docs: string;
  /** One plain sentence on years or resolution, from the provider's documentation. Never a measurement. */
  note?: string;
};

export type CatalogEntry = {
  key: string;
  group: DatasetGroup;
  /** The name growers and judges will recognise, e.g. "SMAP". */
  short: string;
  /** A plain noun for what it is, e.g. "soil moisture". */
  kind: string;
  /** Tested against "<provider> <dataset>" of every Source object in the field files. */
  match: RegExp;
  /** What it measures, in one plain sentence. */
  measures: string;
  /** How Exo Crop uses it. */
  use: string;
  /** "always": listed even when no field file cites it. "cited": listed only when one does. */
  show: "always" | "cited";
  /** "field": evidence inside the field files. "site": used by the site itself (maps, search). */
  scope: "field" | "site";
  /** Used only when no field file cites this dataset. Copied from the file named in the comment. */
  fallback?: DatasetSource;
  /** Places on the site that use it without citing it in a field file. */
  where?: string[];
  /** A credit line the provider asks for. */
  credit?: { text: string; url: string };
  /** Set when the app also reads this live, for any point on Earth (or the part of it the service covers). */
  live?: LiveInfo;
};

/**
 * The live services, in the order the table lists them: the field analysis first (weather, soil, crop
 * history, greenness, terrain), then the forecast, then search and the maps. Each key must name a catalogue
 * entry with a `live` block. To drop a row, remove its key here or its `live` block.
 */
export const LIVE_SERVICE_KEYS: string[] = [
  "power",
  "ssurgo",
  "cdl",
  "modis",
  "open-meteo-elevation",
  "csb",
  "open-meteo",
  "census-geocoder",
  "open-meteo-geocoding",
  "gibs",
];

export const GROUP_ORDER: DatasetGroup[] = ["nasa", "usda", "other"];

// The English `kind`, `measures`, `use` and `live.note` below are the fallback; registry.ts looks each one up
// as dataPage.cat.<key>.<field> (messages/dataPage.ts, English and Spanish). Keep the two in step when editing.
export const CATALOG: CatalogEntry[] = [
  // ------------------------------------------------------------------ NASA
  {
    key: "smap",
    group: "nasa",
    short: "SMAP",
    kind: "soil moisture",
    match: /\bSMAP\b|SPL4SM/i,
    // pipeline/sources/smap.py: surface 0-5 cm and root zone 0-100 cm.
    measures: "How much water the soil holds, at the surface and through the root zone, roughly the top 3 feet.",
    // pipeline/analysis/findings.py (risky-seasons, water-trend); pipeline/model/planting.py (bucket).
    use: "Shows when your field runs dry and whether that is changing, and fills the soil water bucket on the planting page.",
    show: "always",
    scope: "field",
    // pipeline/sources/smap.py SOURCE
    fallback: {
      dataset: "SMAP L4 soil moisture (SPL4SMGP v8)",
      provider: "NASA",
      url: "https://nsidc.org/data/spl4smgp/versions/8",
      years: "2015–2025",
      resolution: "9 km, 3-hourly (daily mean)",
    },
  },
  {
    key: "imerg",
    group: "nasa",
    short: "GPM IMERG",
    kind: "daily rain",
    match: /IMERG/i,
    // pipeline/sources/imerg.py: the Final run is gauge-adjusted.
    measures: "Rain for every day, estimated from a fleet of satellites and corrected with rain gauges.",
    // findings.py (dry spells, heavy-rain days, yearly rain trend); pipeline/model/dataset.py (rain input).
    use: "Counts dry spells and heavy-rain days, tracks the water trend, and gives the planting model its record of past seasons.",
    show: "always",
    scope: "field",
    // pipeline/sources/imerg.py SOURCE
    fallback: {
      dataset: "GPM IMERG Final daily precipitation (V07)",
      provider: "NASA",
      url: "https://disc.gsfc.nasa.gov/datasets/GPM_3IMERGDF_07/summary",
      years: "2000–2025",
      resolution: "0.1° (~10 km), daily",
    },
  },
  {
    key: "modis",
    group: "nasa",
    short: "MODIS / VIIRS",
    kind: "plant greenness",
    // Not a GIBS picture layer, which also has MODIS in its name.
    match: /^(?!.*GIBS).*(?:MOD13|MODIS|VNP13|VIIRS)/i,
    // pipeline/sources/modis.py: MOD13Q1 16-day NDVI composites.
    measures: "How green the ground is, every 16 days, anywhere on Earth. Bare soil reads low; a growing crop reads high.",
    // findings.py: BARE_NDVI = 0.3 on the monthly median. modis.py: VIIRS VNP13A1 is the fallback.
    use: "Finds the months your field sits bare: a month counts as bare when its usual greenness (NDVI) is under 0.3. VIIRS is the stand-by if the aging Terra satellite stops sending MODIS data.",
    show: "always",
    scope: "field",
    // Source: https://modis.ornl.gov/rst/api/v1/ (MOD13Q1 subsets; docs: https://modis.ornl.gov/data/modis_webservice.html).
    // 250 m and 16-day are the product's size and cadence, as in the fallback below; 2000 is its first year.
    live: {
      endpoint: "https://modis.ornl.gov/rst/api/v1/",
      coverage: "global",
      docs: "https://modis.ornl.gov/data/modis_webservice.html",
      note: "A 250 m patch of ground every 16 days, from the year 2000.",
    },
    // pipeline/sources/modis.py SOURCE
    fallback: {
      dataset: "MODIS Terra MOD13Q1 v061 NDVI",
      provider: "NASA",
      url: "https://modis.ornl.gov/data/modis_webservice.html",
      years: "2000-2025",
      resolution: "250 m, 16-day",
    },
  },
  {
    key: "ecostress",
    group: "nasa",
    short: "ECOSTRESS",
    kind: "surface heat",
    match: /ECOSTRESS|ECO_L\d/i,
    // pipeline/sources/ecostress.py: land surface temperature and evapotranspiration, from the ISS.
    measures: "How hot the land surface gets and how much water crops and soil give off, from an instrument on the International Space Station.",
    // ecostress.py: "use this for heat-stress hotspots, not as a daily series".
    use: "Points to heat-stress hot spots within a field. Passes are days to weeks apart and often cloudy, so it backs up other evidence and is never a daily record.",
    show: "always",
    scope: "field",
    // pipeline/sources/ecostress.py SOURCE
    fallback: {
      dataset: "ECOSTRESS LST (ECO_L2T_LSTE v2) and ET (ECO_L3T_JET v2)",
      provider: "NASA",
      url: "https://ecostress.jpl.nasa.gov/data",
      years: "2018–2025 (sparse overpasses)",
      resolution: "70 m",
    },
  },
  {
    key: "grace",
    group: "nasa",
    short: "GRACE-FO",
    kind: "water storage",
    match: /GRACE/i,
    // pipeline/sources/grace.py: monthly terrestrial water storage anomaly.
    measures: "Month-by-month change in all the water held in and on the ground, weighed from orbit through tiny shifts in Earth's gravity.",
    // grace.py: "Treat this as a REGIONAL water trend, never a field-level value."
    use: "Background for the water trend only. One reading spans hundreds of kilometers, so it describes the region, never one field.",
    show: "always",
    scope: "field",
    // pipeline/sources/grace.py SOURCE
    fallback: {
      dataset: "GRACE/GRACE-FO JPL Mascon RL06.3 v04 (CRI) water storage anomaly",
      provider: "NASA",
      url: "https://podaac.jpl.nasa.gov/dataset/TELLUS_GRAC-GRFO_MASCON_CRI_GRID_RL06.3_V4",
      years: "2002-2025",
      resolution: "~300 km (3 deg mascons; 0.25 deg grid is resampled)",
    },
  },
  {
    key: "srtm",
    group: "nasa",
    short: "SRTM",
    kind: "elevation",
    match: /SRTM/i,
    // pipeline/sources/srtm.py: "SRTM flew Feb 2000".
    measures: "The height of the land, mapped from the Space Shuttle in February 2000.",
    // findings.py erosion: rain (R), soil (K) and slope (LS).
    use: "Gives your field's slope, one of three parts of the erosion risk, alongside soil type and heavy rain.",
    show: "always",
    scope: "field",
    // pipeline/sources/srtm.py SOURCE
    fallback: {
      dataset: "SRTM elevation (SRTMGL1 v3)",
      provider: "NASA",
      url: "https://www.earthdata.nasa.gov/data/catalog/lpcloud-srtmgl1-003",
      years: "2000",
      resolution: "30 m",
    },
  },
  {
    key: "power",
    group: "nasa",
    short: "NASA POWER",
    kind: "daily weather record",
    match: /\bPOWER\b/,
    // pipeline/sources/power.py: T2M_MAX, T2M_MIN, RH2M, WS2M, ALLSKY_SFC_SW_DWN. The live server code
    // (src/lib/live/sources/power.ts) asks the same service for PRECTOTCORR (rain), T2M_MAX, T2M_MIN and GWETROOT.
    measures: "Daily rain, highs and lows, humidity, wind, sunshine and root-zone soil wetness, from NASA's global weather record.",
    // findings.py: FROST_C = 0 (32 °F), HEAT_C = 32 (about 90 °F). dataset.py: tmax and VPD inputs.
    use: "Sets your frost window (nights at 32 °F or colder), counts heat days (highs near 90 °F or more) and, for a field you search for, supplies the rain and soil wetness behind its dry-spell and water findings.",
    show: "always",
    scope: "field",
    // Source: https://power.larc.nasa.gov/api/temporal/daily/point (docs: https://power.larc.nasa.gov/docs/services/api/temporal/daily/).
    // "Since 1981" and "about 0.5 degrees" are POWER's documented record start and its MERRA-2 grid (0.5 x 0.625 deg).
    // The app may read a shorter span, so no span of years that the app reads is claimed here.
    live: {
      endpoint: "https://power.larc.nasa.gov/api/temporal/daily/point",
      coverage: "global",
      docs: "https://power.larc.nasa.gov/docs/services/api/temporal/daily/",
      note: "Daily values since 1981 on a grid about 0.5° wide (roughly 50 km).",
    },
    // pipeline/sources/power.py SOURCE
    fallback: {
      dataset: "NASA POWER daily (Agroclimatology)",
      provider: "NASA",
      url: "https://power.larc.nasa.gov/docs/",
      years: "2000-2025",
      resolution: "0.5 x 0.625 deg (meteorology), 1 deg (solar)",
    },
  },
  {
    key: "hls",
    group: "nasa",
    short: "HLS",
    kind: "field-scale greenness",
    match: /Harmonized Landsat|\bHLS/i,
    measures: "Greenness from Landsat and Sentinel-2 images, combined into one record.",
    // docs/spec.md section 4: "MODIS/VIIRS NDVI, Landsat (HLS): bare months, crop stress".
    use: "A sharper second look at bare months, fine enough to pick out a single field.",
    show: "cited",
    scope: "field",
  },
  {
    key: "ldas",
    group: "nasa",
    short: "NLDAS / GLDAS",
    kind: "modeled soil moisture",
    match: /NLDAS|GLDAS/i,
    // pipeline/sources/ldas.py: Noah land surface model, NLDAS-2 in the US, GLDAS-2.1 elsewhere.
    measures: "Soil moisture and rain worked out by NASA land models from weather observations.",
    // docs/spec.md section 4: "NLDAS (US) and GLDAS (global) for earlier years"; pipeline/analysis/findings.py
    // water-trend (long soil-moisture series); pipeline/build.py planting_series (rain and soil fallback).
    // The planting network itself trains on SMAP (train.py --sm smap), so it is not named here.
    use: "Carries the soil-moisture record back before SMAP launched, for the long soil-moisture trend: NLDAS for US fields, GLDAS elsewhere. It also stands in for rain and soil moisture when the satellite record is missing.",
    show: "always",
    scope: "field",
    // pipeline/sources/ldas.py SOURCE
    fallback: {
      dataset: "NLDAS-2 / GLDAS-2.1 Noah soil moisture and precipitation",
      provider: "NASA",
      url: "https://ldas.gsfc.nasa.gov/",
      years: "2000–2025",
      resolution: "0.125° (NLDAS) / 0.25° (GLDAS), daily aggregates",
    },
  },
  {
    key: "blue-marble",
    group: "nasa",
    short: "Blue Marble",
    kind: "Earth image",
    // Not a GIBS picture layer, one of which is also called Blue Marble.
    match: /^(?!.*GIBS).*Blue Marble/i,
    // public/earth/README.md
    measures: "A picture of the whole Earth with land relief and ocean depth, the December 2004 edition.",
    use: "The globe on this page and the flight down to your field. It is a picture only: no advice comes from it.",
    show: "always",
    scope: "site",
    where: ["This page", "The flight to your field"],
    // public/earth/README.md (no ground resolution is documented there, so none is given)
    fallback: {
      dataset: "Blue Marble Next Generation with topography and bathymetry",
      provider: "NASA",
      url: "https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/",
      years: "December 2004",
    },
  },
  {
    key: "gibs",
    group: "nasa",
    short: "NASA GIBS",
    kind: "satellite pictures",
    match: /\bGIBS\b|Global Imagery Browse/i,
    // src/components/shared/SatelliteTile.tsx: MODIS Terra true colour and greenness, and a Blue Marble relief map.
    measures: "Satellite pictures of any place on Earth, drawn on request as a map by NASA's Global Imagery Browse Services.",
    use: "Draws the satellite picture of your field's surroundings on the map outside the six Charlotte-area counties, and in the small locator beside the field pages.",
    show: "always",
    scope: "site",
    where: ["The map outside the six counties", "The field locator"],
    // Source: https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi (docs: https://nasa-gibs.github.io/gibs-api-docs/).
    live: {
      endpoint: "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi",
      coverage: "global",
      docs: "https://nasa-gibs.github.io/gibs-api-docs/",
      note: "Pictures are coarse, 250 m to 500 m a pixel, so one field shows as a few pixels at most.",
    },
    // src/components/shared/SatelliteTile.tsx GIBS_LAYERS: MODIS layers 250 m, relief map 500 m. No years: each picture is dated.
    fallback: {
      dataset: "NASA GIBS Web Map Service (MODIS Terra true color and NDVI, Blue Marble shaded relief)",
      provider: "NASA",
      url: "https://nasa-gibs.github.io/gibs-api-docs/",
      resolution: "250-500 m",
    },
  },

  // ------------------------------------------------------------------ USDA
  {
    key: "cdl",
    group: "usda",
    short: "Cropland Data Layer",
    kind: "crop history",
    match: /Cropland Data Layer|\bCDL\b|CropScape/i,
    // pipeline/sources/cdl.py: the crop at a point each year; contiguous US only.
    measures: "The crop grown on each patch of US farmland each year, mapped from satellite images.",
    // docs/spec.md F1.
    use: "Reads your field's crop history and names the rotation you grow now: the starting point for every comparison.",
    show: "always",
    scope: "field",
    // Source: https://nassgeodata.gmu.edu/axis2/services/CDLService/GetCDLValue (CropScape; docs:
    // https://nassgeodata.gmu.edu/CropScape/devhelp/help.html, not reachable from the build machine, so unchecked).
    // 30 m and 2008 are the figures in the task brief and the fallback below.
    live: {
      endpoint: "https://nassgeodata.gmu.edu/axis2/services/CDLService/GetCDLValue",
      coverage: "us",
      docs: "https://nassgeodata.gmu.edu/CropScape/devhelp/help.html",
      note: "The crop on a 30 m patch for each year since 2008. Nothing outside the United States.",
    },
    // pipeline/sources/cdl.py SOURCE
    fallback: {
      dataset: "Cropland Data Layer (CDL)",
      provider: "USDA",
      url: "https://www.nass.usda.gov/Research_and_Science/Cropland/SARS1a.php",
      years: "2008-2025",
      resolution: "30 m (10 m from 2024)",
    },
  },
  {
    key: "csb",
    group: "usda",
    short: "Crop Sequence Boundaries",
    kind: "field outlines",
    match: /Crop Sequence Bound|\bCSB\b/i,
    // docs/fable-build-prompt.md sections 5.1 and 6: outlines, acres and 15-digit ids.
    measures: "Outlines of crop fields across the US, each with its own 15-digit ID.",
    use: "Finds the fields near your address, draws their outlines and gives each one's acres. You can also open a field by its ID.",
    show: "always",
    scope: "site",
    where: ["Find your field"],
    // Source: https://services3.arcgis.com/g6eV2CrSSwCZj8Mc/arcgis/rest/services/NASS_Crop_Sequence_Boundaries_2024/FeatureServer/0/query
    // (src/lib/live/sources/csb.ts). USDA publishes the boundaries only as a national download
    // (https://www.nass.usda.gov/Research_and_Science/Crop-Sequence-Boundaries/index.php), so the live lookup uses a
    // public 2024 copy on ArcGIS Online. Per that file's header it holds 477,079 of its 477,416 polygons in Minnesota.
    live: {
      endpoint:
        "https://services3.arcgis.com/g6eV2CrSSwCZj8Mc/arcgis/rest/services/NASS_Crop_Sequence_Boundaries_2024/FeatureServer/0/query",
      coverage: "minnesota",
      docs: "https://www.nass.usda.gov/Research_and_Science/Crop-Sequence-Boundaries/index.php",
      note: "A public copy of the 2024 USDA boundaries that holds almost only Minnesota. Elsewhere the field outline is left out.",
    },
    // Years and resolution are not documented in the repo, so none are given.
    fallback: {
      dataset: "USDA NASS Crop Sequence Boundaries",
      provider: "USDA",
      url: "https://www.nass.usda.gov/research-and-science/crop-sequence-boundaries",
    },
  },
  {
    key: "ssurgo",
    group: "usda",
    short: "SSURGO",
    kind: "soils",
    match: /SSURGO|Soil Survey/i,
    // pipeline/sources/ssurgo.py: texture, available water storage, K factor, drainage class.
    measures: "The soil under your field from the national soil survey: its texture, how much water it holds, how easily it erodes and how well it drains.",
    // pipeline/model/planting.py capacity_mm(); findings.py erosion K factor.
    use: "Sizes the soil water bucket on the planting page and supplies the soil part of the erosion risk.",
    show: "always",
    scope: "field",
    // Source: https://sdmdataaccess.sc.egov.usda.gov/Tabular/post.rest (Soil Data Access; docs:
    // https://sdmdataaccess.sc.egov.usda.gov/WebServiceHelp.aspx). The survey is a map of soil units drawn at
    // county-survey scale (see the fallback below), so no ground size in metres is stated.
    live: {
      endpoint: "https://sdmdataaccess.sc.egov.usda.gov/Tabular/post.rest",
      coverage: "us",
      docs: "https://sdmdataaccess.sc.egov.usda.gov/WebServiceHelp.aspx",
      note: "Soil units drawn on county survey maps. Nothing outside the United States.",
    },
    // pipeline/sources/ssurgo.py SOURCE
    fallback: {
      dataset: "SSURGO (Soil Data Access)",
      provider: "USDA",
      url: "https://sdmdataaccess.sc.egov.usda.gov/",
      resolution: "1:12,000-1:24,000 soil survey map units",
    },
  },
  {
    key: "nass",
    group: "usda",
    short: "NASS QuickStats",
    kind: "yields and prices",
    match: /Quick ?Stats/i,
    // pipeline/sources/nass.py: county yields; prices received by NC growers.
    measures: "County crop yields and the prices North Carolina growers were paid, from USDA surveys.",
    // docs/spec.md F4 and section 4: validation; 5-year marketing-year average price x yield.
    use: "Checks our results against real county yields and sets the income score: the 5-year average price times yield. That is gross revenue, not profit.",
    show: "always",
    scope: "field",
    // pipeline/sources/nass.py SOURCE
    fallback: {
      dataset: "NASS Quick Stats county estimates",
      provider: "USDA",
      url: "https://quickstats.nass.usda.gov/",
      resolution: "county",
    },
  },

  // ------------------------------------------------------------------ forecast, ground checks, maps
  {
    key: "open-meteo",
    group: "other",
    short: "Open-Meteo",
    kind: "weather forecast",
    // Not the elevation and geocoding entries below, which share the provider name: the whole text is checked.
    match: /^(?!.*(?:Elevation|Geocoding)).*Open-?Meteo/i,
    // pipeline/sources/openmeteo.py DAILY_VARS: rain, temperature, reference ET, vapour pressure deficit.
    measures: "The weather forecast for the next 16 days: rain, temperature and how fast the air will dry the soil.",
    // src/app/api/forecast/route.ts: live when online, the saved snapshot otherwise.
    use: "Looks ahead for the 14-day planting calendar and the soil water bucket. Online, the forecast is live; offline, the page uses a saved copy.",
    show: "always",
    scope: "site",
    where: ["When to plant"],
    // Source: https://api.open-meteo.com/v1/forecast (docs: https://open-meteo.com/en/docs). 16 days is the span the
    // planting calendar asks for (pipeline/sources/openmeteo.py).
    live: {
      endpoint: "https://api.open-meteo.com/v1/forecast",
      coverage: "global",
      docs: "https://open-meteo.com/en/docs",
      note: "The next 16 days, for any point on Earth.",
    },
    // openmeteo.py: CC BY 4.0, credit "Weather data by Open-Meteo.com" wherever the data are shown.
    credit: { text: "Weather data by Open-Meteo.com", url: "https://open-meteo.com/" },
    // pipeline/sources/openmeteo.py SOURCE
    fallback: {
      dataset: "Open-Meteo weather forecast (16 days)",
      provider: "Open-Meteo",
      url: "https://open-meteo.com/en/docs",
      years: "forecast",
      resolution: "best-match model, 1-25 km",
    },
  },
  {
    key: "open-meteo-elevation",
    group: "other",
    short: "Open-Meteo Elevation",
    kind: "terrain height and slope",
    match: /Open-?Meteo Elevation|Copernicus DEM/i,
    // src/lib/live/sources/elevation.ts: nine heights 100 m apart give the slope (Horn's 3 x 3 method).
    measures: "The height of the land above sea level, from the European Copernicus elevation model.",
    use: "Gives the slope of a field you search for, which feeds its erosion risk, anywhere on Earth.",
    show: "always",
    scope: "site",
    where: ["Fields you search for"],
    // Open-Meteo asks for a credit wherever its data are shown (https://open-meteo.com/en/license).
    credit: { text: "Data by Open-Meteo.com", url: "https://open-meteo.com/" },
    // Source: https://api.open-meteo.com/v1/elevation (docs: https://open-meteo.com/en/docs/elevation-api).
    live: {
      endpoint: "https://api.open-meteo.com/v1/elevation",
      coverage: "global",
      docs: "https://open-meteo.com/en/docs/elevation-api",
      note: "Heights on a 90 m grid.",
    },
    // src/lib/live/sources/elevation.ts SOURCE
    fallback: {
      dataset: "Copernicus DEM GLO-90 via the Open-Meteo Elevation API",
      provider: "Open-Meteo",
      url: "https://open-meteo.com/en/docs/elevation-api",
      resolution: "90 m",
    },
  },
  {
    key: "open-meteo-geocoding",
    group: "other",
    short: "Open-Meteo Geocoding",
    kind: "place search",
    match: /Open-?Meteo Geocoding/i,
    measures: "Matches the name of a town, region or country anywhere in the world to a point on the map.",
    use: "The place-name search on the first page, for anywhere the US address search does not reach.",
    show: "always",
    scope: "site",
    where: ["Find your field"],
    // Open-Meteo asks for a credit wherever its data are shown (https://open-meteo.com/en/license).
    credit: { text: "Data by Open-Meteo.com", url: "https://open-meteo.com/" },
    // Source: https://geocoding-api.open-meteo.com/v1/search (docs: https://open-meteo.com/en/docs/geocoding-api).
    live: {
      endpoint: "https://geocoding-api.open-meteo.com/v1/search",
      coverage: "global",
      docs: "https://open-meteo.com/en/docs/geocoding-api",
      note: "Place names worldwide, not street addresses.",
    },
    // Years and resolution are not documented for a search service, so none are given.
    fallback: {
      dataset: "Open-Meteo Geocoding API (place search)",
      provider: "Open-Meteo",
      url: "https://open-meteo.com/en/docs/geocoding-api",
    },
  },
  {
    key: "cocorahs",
    group: "other",
    short: "CoCoRaHS",
    kind: "rain gauges",
    match: /CoCoRaHS/i,
    // pipeline/sources/cocorahs.py: volunteer gauges near each Charlotte-area field, for checking IMERG.
    measures: "Daily rain measured by volunteers with gauges in their own yards.",
    use: "A ground check on the satellite rainfall near Charlotte-area fields.",
    show: "always",
    scope: "field",
    // pipeline/sources/cocorahs.py SOURCE
    fallback: {
      dataset: "CoCoRaHS daily precipitation (via RCC-ACIS)",
      provider: "CoCoRaHS",
      url: "https://www.cocorahs.org/",
      years: "1998-present",
      resolution: "point gauges",
    },
  },
  {
    key: "gaez",
    group: "other",
    short: "FAO GAEZ",
    kind: "crop suitability",
    match: /GAEZ/i,
    // pipeline/sources/gaez.py: rain-fed suitability for maize and sorghum; Honduras only.
    measures: "How well a crop suits the local climate and land, from the Food and Agriculture Organization's global study.",
    use: "Used for Honduras only, where there is no USDA crop or soil record, to compare how well maize and sorghum suit the land.",
    show: "always",
    scope: "field",
    // pipeline/sources/gaez.py SOURCE
    fallback: {
      dataset: "FAO GAEZ v4 crop suitability (rainfed)",
      provider: "FAO",
      url: "https://gaez.fao.org/pages/data-access-download",
      years: "1981-2010; 2041-2070 projections",
      resolution: "5 arc-min (~9 km)",
    },
  },
  {
    key: "census-geocoder",
    group: "other",
    short: "US Census Geocoder",
    kind: "address search",
    match: /Census (?:Bureau )?Geocoder/i,
    // docs/fable-build-prompt.md sections 5.1 and 6.
    measures: "Matches a US street address to a point on the map.",
    use: "The address search on the first page: we match what you type, then look for fields near that point.",
    show: "always",
    scope: "site",
    where: ["Find your field"],
    // Source: https://geocoding.geo.census.gov/geocoder/ (docs: https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html).
    live: {
      endpoint: "https://geocoding.geo.census.gov/geocoder/",
      coverage: "us",
      docs: "https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html",
      note: "Street addresses in the United States only.",
    },
    fallback: {
      dataset: "Geocoder (address search)",
      provider: "US Census Bureau",
      url: "https://geocoding.geo.census.gov/geocoder/",
    },
  },
  {
    key: "census-tiger",
    group: "other",
    short: "Census TIGERweb",
    kind: "county outlines",
    match: /TIGER/i,
    // src/components/shared/geo/counties.ts header.
    measures: "County boundary lines from the US Census Bureau.",
    use: "The county outlines on every map, simplified and bundled with the site so the maps work without internet.",
    show: "always",
    scope: "site",
    where: ["Every map"],
    fallback: {
      dataset: "US Census Bureau TIGERweb, State_County MapServer (counties)",
      provider: "US Census Bureau",
      url: "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/1",
    },
  },
];

export type GroupCopy = { id: string; eyebrow: string; title: string; jump: string; lede: string };

/** The heading copy of each dataset group on /data, in the given language. */
export function groupCopy(locale: Locale = "en"): Record<DatasetGroup, GroupCopy> {
  const t = makeT(locale);
  return {
    nasa: {
      id: "nasa",
      eyebrow: "NASA",
      title: t("dataPage.group.nasa.title"),
      jump: "NASA",
      lede: t("dataPage.group.nasa.lede"),
    },
    usda: {
      id: "usda",
      eyebrow: "USDA",
      title: t("dataPage.group.usda.title"),
      jump: "USDA",
      lede: t("dataPage.group.usda.lede"),
    },
    other: {
      id: "more",
      eyebrow: t("dataPage.group.other.eyebrow"),
      title: t("dataPage.group.other.title"),
      jump: t("dataPage.group.other.jump"),
      lede: t("dataPage.group.other.lede"),
    },
  };
}
