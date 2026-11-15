import { BASELINE_SCENARIO } from "@/components/shared/nav";

// The named what-if scenarios (map view -> Compare). No continuous dial: five named futures.
// Keys match data/scenarios.json ("t+<summer warming>_r<% summer rain change>").
//
// OPEN QUESTION FOR THE LEAD: data/README.md says the "t" number is degrees Celsius, while the
// build prompt labels the same keys in degrees Fahrenheit. The unit lives in this one constant so
// it can be corrected in one place once the pipeline owner confirms.
export const SCENARIO_TEMP_UNIT = "°C";

/** What the what-if picker says while it is switched off (a field with no data/scenarios.json rows). */
export const NO_WHAT_IFS_NOTE = "What-ifs are worked out for the sample fields only.";

/** True when at least one what-if has scores for this field (live fields have none: scenarios is {}). */
export function hasWhatIfs(scenarios: Record<string, unknown> | null | undefined): boolean {
  return !!scenarios && typeof scenarios === "object" && Object.keys(scenarios).length > 0;
}

export type ScenarioDef = {
  key: string;
  /** Button label. */
  name: string;
  /** Short form for banners: "+2 °F, -20 % summer rain". Null for today. */
  detail: string | null;
  /** Banner lead-in: "Showing a hotter, drier future". */
  showing: string | null;
  warming: number;
  rainPct: number;
};

const u = SCENARIO_TEMP_UNIT;

export const SCENARIOS: ScenarioDef[] = [
  { key: BASELINE_SCENARIO, name: "Today", detail: null, showing: null, warming: 0, rainPct: 0 },
  { key: "t+1_r+0", name: `+1 ${u} summers`, detail: `+1 ${u}`, showing: "Showing a hotter future", warming: 1, rainPct: 0 },
  { key: "t+2_r+0", name: `+2 ${u} summers`, detail: `+2 ${u}`, showing: "Showing a hotter future", warming: 2, rainPct: 0 },
  {
    key: "t+0_r-10",
    name: "Drier summers (-10 %)",
    detail: "-10 % summer rain",
    showing: "Showing a drier future",
    warming: 0,
    rainPct: -10,
  },
  {
    key: "t+2_r-20",
    name: `Hotter and drier (+2 ${u}, -20 %)`,
    detail: `+2 ${u}, -20 % summer rain`,
    showing: "Showing a hotter, drier future",
    warming: 2,
    rainPct: -20,
  },
];

/** The scenario for a `?scenario=` value; anything unknown is today. */
export function scenarioFromParam(value: string | null | undefined): ScenarioDef {
  return SCENARIOS.find((s) => s.key === value) ?? SCENARIOS[0];
}

export function isBaseline(s: ScenarioDef): boolean {
  return s.key === BASELINE_SCENARIO;
}
