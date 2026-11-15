// Which datasets each map layer is documented to come from.
//
// The layer files (data/maps/<layer>.json) carry no `sources` yet, and the pipeline has no step
// that writes them. So the names below are copied from the project's own documents, and from
// nothing else:
//   docs/spec.md section 3, F2: "bare months (NDVI); ... erosion risk (SRTM slope, SSURGO
//     erodibility, heavy-rain days); frost window (POWER)".
//   docs/spec.md section 4, the data table: GPM IMERG daily rainfall is used for F8 (the maps);
//     MODIS/VIIRS NDVI for bare months; NASA POWER for the frost window; SRTM elevation for slope
//     and erosion; SSURGO soils for erodibility.
//   pipeline/sources/<name>.py, SOURCE: the dataset names and landing pages used here.
// Years and cell size are NOT taken from here: the map reads them from the layer file itself.
// When a layer file gains its own `sources`, the map shows those instead (see layerModel.ts).

import type { MessageKey } from "@/lib/i18n/translate";
import type { MapLayerId, Source } from "@/lib/types";

// pipeline/sources/imerg.py: https://disc.gsfc.nasa.gov/datasets/GPM_3IMERGDF_07/summary
const IMERG: Source = {
  dataset: "GPM IMERG Final daily precipitation (V07)",
  provider: "NASA",
  url: "https://disc.gsfc.nasa.gov/datasets/GPM_3IMERGDF_07/summary",
};
// pipeline/sources/modis.py: https://modis.ornl.gov/data/modis_webservice.html
const MODIS: Source = {
  dataset: "MODIS Terra MOD13Q1 v061 NDVI",
  provider: "NASA",
  url: "https://modis.ornl.gov/data/modis_webservice.html",
};
// pipeline/sources/power.py: https://power.larc.nasa.gov/docs/
const POWER: Source = {
  dataset: "NASA POWER daily (Agroclimatology)",
  provider: "NASA",
  url: "https://power.larc.nasa.gov/docs/",
};
// pipeline/sources/srtm.py: https://www.earthdata.nasa.gov/data/catalog/lpcloud-srtmgl1-003
const SRTM: Source = {
  dataset: "SRTM elevation (SRTMGL1 v3)",
  provider: "NASA",
  url: "https://www.earthdata.nasa.gov/data/catalog/lpcloud-srtmgl1-003",
};
// pipeline/sources/ssurgo.py: https://sdmdataaccess.sc.egov.usda.gov/
const SSURGO: Source = {
  dataset: "SSURGO (Soil Data Access)",
  provider: "USDA",
  url: "https://sdmdataaccess.sc.egov.usda.gov/",
};

export type DocumentedSources = {
  sources: Source[];
  /** A part of the layer that the documents do not tie to a dataset (a message key). */
  gap?: MessageKey;
};

export const DOCUMENTED_SOURCES: Record<MapLayerId, DocumentedSources> = {
  // The layer is titled "rain minus crop water use". The spec names IMERG rainfall for the maps;
  // it does not say which dataset gives crop water use for this layer, so that part is not cited.
  "water-stress": { sources: [IMERG], gap: "map.gap.water" },
  // docs/spec.md F2: erosion risk is "SRTM slope, SSURGO erodibility, heavy-rain days" (IMERG).
  // No document ties the bare-soil part of the layer's title to a dataset, so MODIS is not cited.
  erosion: { sources: [SRTM, SSURGO, IMERG], gap: "map.gap.erosion" },
  frost: { sources: [POWER] },
  "bare-months": { sources: [MODIS] },
};
