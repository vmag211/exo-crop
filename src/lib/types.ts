// Shared data contracts between the Python pipeline (writes data/*.json) and the frontend.
// Mirrors docs/prd-frontend.md section 6 exactly. Field names are fixed: ask the lead before changing any.

/** One item of data/fields/index.json (PRD: FieldIndex item). */
export type FieldSummary = {
  id: string;
  name: string;
  county: string;
  lat: number;
  lon: number;
  rotationLabel: string;
  /** Optional extras (additive): field area, region key ("piedmont", "choluteca", ...), country, state or department, current crop. */
  acres?: number;
  region?: string;
  country?: string;
  admin?: string;
  currentCrop?: string;
};

/** data/fields/index.json */
export type FieldIndex = FieldSummary[];

export type SourceProvider = "NASA" | "USDA" | "Open-Meteo" | "FAO" | "CoCoRaHS";

export type Source = {
  dataset: string;
  provider: SourceProvider;
  years?: string;
  resolution?: string;
  url: string;
};

export type RiskLevel = "low" | "medium" | "high";

export type FindingId = "bare-months" | "risky-seasons" | "water-trend" | "erosion" | "frost";

export type FindingChartKind = "months" | "monthlyBars" | "line" | "level" | "dateRange";

export type Finding = {
  id: FindingId;
  /** Plain-language sentence. */
  headline: string;
  level?: RiskLevel;
  confidence: "high" | "medium" | "low";
  glossaryKey?: string;
  chart: { kind: FindingChartKind; data: unknown };
  sources: Source[];
};

export type ScoreKey = "water" | "soil" | "erosion" | "nitrogen" | "pests" | "climateFit" | "market";

/** Each score is 0-100. */
export type StrategyScores = Record<ScoreKey, number>;

export type Strategy = {
  id: string;
  name: string;
  sequence: string[];
  isCurrent: boolean;
  summary: string;
  scores: StrategyScores;
  why: string;
  evidence: { text: string; source: Source }[];
  benefits: string[];
  gaps: string[];
  checkLocally: string[];
};

export type PlantingDay = {
  date: string;
  risk: number;
  level: RiskLevel;
  reasons: string[];
};

export type Planting = {
  crop: string;
  /** 14 days. */
  days: PlantingDay[];
  bestDate: string;
  bucket: { currentPct: number; plantLinePct: number; forecastMm: number; capacityMm: number };
  modelNote: string;
};

export type SavedAnswer = { question: string; answer: string; sources: Source[] };

/** data/fields/<id>.json */
export type Field = {
  id: string;
  name: string;
  county: string;
  lat: number;
  lon: number;
  acres?: number;
  /** From USDA CDL. */
  cropHistory: { year: number; crop: string }[];
  /** e.g. { label: "Corn → Soybean", sequence: ["corn", "soybean"] } */
  rotation: { label: string; sequence: string[] };
  /** F2, five items. */
  findings: Finding[];
  /** F4, 3+ items, includes the current one. */
  strategies: Strategy[];
  /** F5 */
  planting: Planting;
  /** F7 offline answers. */
  savedAnswers: SavedAnswer[];
};

/** data/glossary.json */
export type Glossary = Record<string, { term: string; plain: string }>;

export const MAP_LAYERS = ["water-stress", "erosion", "frost", "bare-months"] as const;
export type MapLayerId = (typeof MAP_LAYERS)[number];

/** data/maps/<layer>.json */
export type MapLayer = {
  layer: string;
  years: number[];
  grid: { lat: number; lon: number; values: number[] }[];
  legend: { low: string; high: string };
};

/**
 * data/scenarios.json: scenarioKey (e.g. "t+2_r-10") -> fieldId -> strategyId -> scores.
 */
export type Scenarios = Record<string, Record<string, Record<string, StrategyScores>>>;

// ---------------------------------------------------------------------------
// Frontend-only types (not written by the pipeline).

export type PriorityKey = "water" | "soil" | "erosion" | "nitrogen" | "forage" | "income";
export type LimitKey = "irrigation" | "noTill" | "livestock" | "specialtyMarket";

/** F3 priorities (each slider 0-5) and limit switches. */
export type Priorities = Record<PriorityKey, number> & {
  limits: Record<LimitKey, boolean>;
};
