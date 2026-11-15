// Live field analysis: the five F2 findings for any point on Earth, from NASA POWER daily data.
// Pure functions (no I/O, no clock). See findings.ts for the method and data/README.md for the chart shapes.
// The self-test lives in ./selftest (runSelfTest) and is not re-exported here, to keep it out of server bundles.

export type { ClimateDaily, ClimateSummary, CoverState, FindingInputs } from "./inputs";
export { buildFindings, lsFactor, rainfallErosivity } from "./findings";
export { analyzeClimate, computeFrost, monthlyRainClimatology, summarizeClimate } from "./summary";
export type { ClimateAnalysis, FrostDates, FrostStats, SeasonPoint } from "./summary";
export * as stats from "./stats";
