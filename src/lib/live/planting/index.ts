// Planting calendar for any point: look-alike-seasons baseline, soil-water bucket, 16-day forecast.
// Only forecast.ts does I/O; everything else is pure.

export { fetchForecast, FORECAST_SOURCE } from "./forecast";
export type { ForecastDaily, ForecastResult } from "./forecast";
export { AnalogBaseline, buildSamples, dryLabel } from "./baseline";
export type { BaselineResult, Sample } from "./baseline";
export {
  DEFAULT_CAPACITY_MM,
  extraterrestrialRadiation,
  hargreavesEt0,
  INFILTRATION,
  planBucket,
  STALE_DAYS,
  stepBucket,
} from "./bucket";
export type { BucketPlan, StartSource } from "./bucket";
export { buildPlanting, buildPlantingDetailed, chooseCrop, levelFor, LEVEL_HIGH, LEVEL_MEDIUM, noWindowSentence } from "./planting";
export type { ClimateDaily, CropChoice, PlantingInput, PlantingMeta, PlantingWindow } from "./planting";
export { runSelfTest } from "./selftest";
