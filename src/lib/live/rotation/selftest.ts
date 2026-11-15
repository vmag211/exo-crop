// Self-test for the rotation side. Pure: build it to CommonJS and call runSelfTest(); it returns the
// failures (an empty list means everything passed). Not imported by the app.
//
//   pnpm exec tsc --module commonjs --moduleResolution node10 --target es2022 --skipLibCheck \
//     --resolveJsonModule --outDir $SCRATCH/out src/lib/live/rotation/selftest.ts
//   node -e 'console.log(require("$SCRATCH/out/lib/live/rotation/selftest.js").runSelfTest())'

import { cropKind } from "../../../components/shared/crops";
import { layoutSeasons, seasonShiftOfField } from "../../../components/shared/seasons";
import {
  REGIONS,
  growingMonths,
  isRegion,
  regionFor,
  regionOfField,
  seasonShiftMonths,
  trendMonths,
  type Region,
} from "../../regions";
import type { Source, SourceProvider, Strategy, StrategyScores } from "../../types";
import { candidatesFor } from "./catalog";
import { coverMonthsForRotation } from "./cover";
import { assumedHistory, detectRotation } from "./detect";
import { ALIASES, CROPS, REFERENCES, hasCrop } from "./cropFacts";
import { sameCycle, sequenceToYears } from "./years";
import { buildRotationAnalysis, plantingWindows } from "./index";
import { REGION_DEFAULTS, type FieldMetrics } from "./metrics";
import { SCENARIO_KEYS, SCORE_KEYS } from "./scoring";

const PROVIDERS: SourceProvider[] = ["NASA", "USDA", "Open-Meteo", "FAO", "CoCoRaHS"];

const src = (dataset: string, provider: SourceProvider): Source => ({
  dataset,
  provider,
  url: `https://example.invalid/${dataset.toLowerCase().replace(/\W+/g, "-")}`,
});

/** A FieldMetrics for a region, with or without a climate record and a crop history. */
function metricsFor(region: Region, withClimate: boolean, withHistory: boolean): FieldMetrics {
  const d = REGION_DEFAULTS[region];
  const us = ["piedmont", "southeast", "cornbelt", "plains", "delta", "california"].includes(region);
  return {
    region,
    us,
    shift: region === "temperate" ? 6 : region === "tropical" ? 3 : 0,
    climate: withClimate
      ? {
          annualRainMm: d.annualRainMm,
          growingRainMm: d.annualRainMm * 0.6,
          dryShare: d.dryShare,
          dryChange: 1.4,
          heatDaysPerYear: d.heatDays,
          heavyRainDaysPerYear: 8,
          rainTrendPctPerDecade: -3,
          rainTrendDir: "down",
          soilWetTrendDir: "down",
          frostFreeDays: d.frostFreeDays >= 365 ? null : d.frostFreeDays,
          lastSpringFrost: d.lastSpringFrost,
          firstFallFrost: d.firstFallFrost,
          firstFallFrostEarly: d.firstFallFrostEarly,
        }
      : null,
    bareMonths: [12, 1, 2, 3],
    erosionLevel: "medium",
    slopePct: withClimate ? 6 : null,
    kFactor: withClimate ? 0.32 : null,
    awsMm: withClimate ? 160 : null,
    irrigated: d.irrigated,
    sources: {
      climate: withClimate ? src("NASA POWER daily", "NASA") : null,
      soil: withClimate ? src("SSURGO soil survey", "USDA") : null,
      slope: withClimate ? src("SRTM elevation", "NASA") : null,
      cover: withClimate ? src("MODIS NDVI", "NASA") : null,
      cropHistory: withHistory ? src("USDA Cropland Data Layer", "USDA") : null,
    },
  };
}

const SCORE_KEYS_LIST = SCORE_KEYS as readonly string[];

function checkStrategies(label: string, strategies: Strategy[], region: Region, shift: number, fail: (m: string) => void) {
  if (strategies.length < 3 || strategies.length > 5) fail(`${label}: ${strategies.length} strategies, want 3 to 5`);
  const current = strategies.filter((s) => s.isCurrent);
  if (current.length !== 1) fail(`${label}: ${current.length} current strategies, want exactly 1`);
  if (new Set(strategies.map((s) => s.id)).size !== strategies.length) fail(`${label}: duplicate strategy ids`);
  for (const s of strategies) {
    const where = `${label} / ${s.id}`;
    const keys = Object.keys(s.scores);
    if (keys.length !== SCORE_KEYS_LIST.length || !SCORE_KEYS_LIST.every((k) => keys.includes(k))) fail(`${where}: score keys ${keys.join()}`);
    for (const [k, v] of Object.entries(s.scores)) {
      if (!Number.isInteger(v) || v < 0 || v > 100) fail(`${where}: score ${k}=${v} is not an integer 0-100`);
    }
    if (s.evidence.length < 2) fail(`${where}: ${s.evidence.length} evidence items, want at least 2`);
    for (const e of s.evidence) {
      if (!e.text || !e.source || !PROVIDERS.includes(e.source.provider) || !e.source.dataset || !e.source.url) {
        fail(`${where}: evidence without a proper source: ${JSON.stringify(e)}`);
      }
    }
    for (const field of ["benefits", "gaps", "checkLocally"] as const) {
      if (s[field].length === 0 || s[field].some((x) => typeof x !== "string" || x.trim() === "")) fail(`${where}: ${field} is empty or has a blank line`);
    }
    if (!s.summary || !s.why || !s.name) fail(`${where}: missing summary, why or name`);
    if (s.sequence.length === 0) fail(`${where}: empty sequence`);
    for (const name of s.sequence) {
      if (cropKind(name) === null) fail(`${where}: "${name}" has no cropKind`);
    }
    const layout = layoutSeasons(s.sequence, region, 24, shift);
    if (layout.unknown.length > 0) fail(`${where}: season layout cannot place ${layout.unknown.join(", ")}`);
    const text = [s.summary, s.why, ...s.benefits, ...s.gaps, ...s.checkLocally, ...s.evidence.map((e) => e.text)].join(" ");
    if (/\bfarmers?\b/i.test(text)) fail(`${where}: the word "farmer" appears (say "grower" or "your field")`);
    if (/undefined|NaN|\[object/.test(text)) fail(`${where}: broken text (undefined / NaN)`);
  }
}

function checkScenarios(
  label: string,
  strategies: Strategy[],
  scenarios: Record<string, Record<string, StrategyScores>>,
  fail: (m: string) => void,
) {
  if (Object.keys(scenarios).length !== 9 || !SCENARIO_KEYS.every((k) => k in scenarios)) fail(`${label}: scenario keys ${Object.keys(scenarios).join()}`);
  const base = scenarios["t+0_r+0"];
  for (const s of strategies) {
    const row = base?.[s.id];
    if (!row) {
      fail(`${label} / ${s.id}: missing from t+0_r+0`);
      continue;
    }
    for (const k of SCORE_KEYS) if (row[k] !== s.scores[k]) fail(`${label} / ${s.id}: t+0_r+0 ${k} ${row[k]} differs from the card ${s.scores[k]}`);
  }
  let waterDrop = false;
  let climateDrop = false;
  for (const s of strategies) {
    const hot = scenarios["t+2_r-20"]?.[s.id];
    const warm = scenarios["t+2_r+0"]?.[s.id];
    const dry = scenarios["t+0_r-20"]?.[s.id];
    if (!hot || !warm || !dry) {
      fail(`${label} / ${s.id}: scenario rows missing`);
      continue;
    }
    for (const [name, row] of [
      ["t+2_r-20", hot],
      ["t+2_r+0", warm],
      ["t+0_r-20", dry],
    ] as const) {
      if (row.water > s.scores.water) fail(`${label} / ${s.id}: ${name} raised water ${s.scores.water} -> ${row.water}`);
      // Warming also lengthens the frost-free season, which can lift a frost-limited crop by a point or two.
      if (row.climateFit > s.scores.climateFit + 2) fail(`${label} / ${s.id}: ${name} raised climateFit ${s.scores.climateFit} -> ${row.climateFit}`);
    }
    if (hot.water < s.scores.water) waterDrop = true;
    if (hot.climateFit < s.scores.climateFit) climateDrop = true;
  }
  if (!waterDrop) fail(`${label}: hotter and drier changed no water score`);
  // The Central Valley is already at the model's ceiling for heat days and dry spells (the pressures are capped).
  if (!climateDrop && !label.startsWith("california")) fail(`${label}: hotter and drier changed no climateFit score`);
}

/** Run every check. Returns the failures; an empty list means all passed. */
export function runSelfTest(): string[] {
  const failures: string[] = [];
  const fail = (m: string) => failures.push(m);

  // ---- regions
  const points: [number, number, string | undefined, Region][] = [
    [42.03, -93.45, undefined, "cornbelt"],
    [37.5, -97.4, undefined, "plains"],
    [35.6, -90.6, undefined, "delta"],
    [36.7, -119.8, undefined, "california"],
    [31.2, -84.2, undefined, "southeast"],
    [35.0, -80.5, undefined, "piedmont"],
    [14.8, -89.5, "GT", "dry-corridor"],
    [-34.6, -60.0, undefined, "temperate"],
    [-12.5, -55.7, undefined, "tropical"],
    [43.0, -81.0, "CA", "temperate"], // Ontario: not a US box
    [13.3, -87.2, "HN", "dry-corridor"],
    [40.4, -3.7, "ES", "temperate"],
    [0, 0, undefined, "tropical"],
    [37.9, 114.7, "CN", "north-china-plain"],
    [43.5, 124.8, "CN", "northeast-china"],
    [35.2, 107.7, "CN", "loess-plateau"],
    [31.6, 120.7, "CN", "yangtze"],
    [23.1, 113.3, "CN", "tropical"], // Guangdong: outside the four grain-region boxes
  ];
  for (const [lat, lon, cc, want] of points) {
    const got = regionFor(lat, lon, cc);
    if (got !== want) fail(`regionFor(${lat}, ${lon}, ${cc ?? "-"}) = ${got}, want ${want}`);
  }
  for (const lat of [-80, -45, -10, 0, 10, 30, 50, 70]) {
    for (const lon of [-150, -100, -60, 0, 80, 140]) {
      if (regionFor(lat, lon) === "choluteca") fail(`regionFor(${lat}, ${lon}) returned choluteca`);
    }
  }
  if (regionOfField({ id: "choluteca", lat: 13.3, lon: -87.2 }) !== "choluteca") fail("regionOfField: choluteca id");
  if (regionOfField({ id: "x", lat: 13.3, lon: -87.2, _meta: { coarse: true } }) !== "choluteca") fail("regionOfField: coarse");
  if (regionOfField({ id: "p-1-n1", lat: 42, lon: -93.4, _meta: { region: "plains" } }) !== "plains") fail("regionOfField: _meta.region wins");
  if (regionOfField({ id: "p-1-n1", lat: 42, lon: -93.4, _meta: { region: "nonsense" } }) !== "cornbelt") fail("regionOfField: invalid _meta.region falls back to the point");
  if (!isRegion("delta") || isRegion("charlotte") || isRegion(3)) fail("isRegion");
  if (seasonShiftMonths("temperate", -34.6) !== 6 || seasonShiftMonths("temperate", 40) !== 0) fail("seasonShiftMonths temperate");
  if (seasonShiftMonths("tropical", -12.5) !== 0) fail("seasonShiftMonths tropical without rain data");
  // Rain peaks Dec-Apr (wettest five months start in December = index 11): the shift is 11 - 4 = 7.
  const wetSouth = [250, 220, 200, 150, 60, 20, 10, 10, 30, 80, 100, 260];
  if (seasonShiftMonths("tropical", -12.5, wetSouth) !== 7) fail(`seasonShiftMonths tropical south = ${seasonShiftMonths("tropical", -12.5, wetSouth)}, want 7`);
  if (REGIONS.some((r) => r !== "temperate" && r !== "tropical" && seasonShiftMonths(r, -20, wetSouth) !== 0)) fail("seasonShiftMonths: fixed regions must be 0");
  if (trendMonths("piedmont", 0).word !== "June–August") fail(`trendMonths piedmont ${trendMonths("piedmont", 0).word}`);
  if (trendMonths("california", 0).word !== "November–March") fail("trendMonths california");
  if (trendMonths("choluteca", 0).word !== "May–October") fail("trendMonths choluteca");
  if (trendMonths("temperate", 6).word !== "December–February") fail(`trendMonths temperate south ${trendMonths("temperate", 6).word}`);
  if (growingMonths("cornbelt", 0).join() !== "5,6,7,8,9") fail(`growingMonths cornbelt ${growingMonths("cornbelt", 0).join()}`);
  if (seasonShiftOfField({ _meta: { seasonShiftMonths: 4 } }) !== 4 || seasonShiftOfField({ _meta: { seasonShiftMonths: "4" } }) !== 0 || seasonShiftOfField({}) !== 0) fail("seasonShiftOfField");

  // ---- crop kinds
  const kinds: [string, string][] = [
    ["corn", "corn"],
    ["soybeans", "soybean"],
    ["velvet bean", "cover"],
    ["crimson clover", "cover"],
    ["maize", "corn"],
    ["wheat", "wheat"],
    ["cotton", "cotton"],
    ["rice", "rice"],
    ["beans", "beans"],
    ["dry beans", "beans"],
    ["peanuts", "other"],
    ["tomato", "other"],
    ["barley", "other"],
    ["winter wheat forage", "wheat"],
    ["corn silage", "corn"],
    ["maize (primera)", "corn"],
    ["beans (postrera)", "beans"],
    ["fallow year", "bare"],
    ["double-crop soybean", "dcsoy"],
  ];
  for (const [name, want] of kinds) if (cropKind(name) !== want) fail(`cropKind("${name}") = ${cropKind(name)}, want ${want}`);

  // ---- the crop facts table is internally consistent
  for (const [alias, key] of Object.entries(ALIASES)) if (!hasCrop(key)) fail(`alias "${alias}" points at unknown crop "${key}"`);
  for (const [key, c] of Object.entries(CROPS)) {
    if (Object.keys(c.coverMonths).length === 0) fail(`crop ${key}: no cover months`);
    for (const [group, months] of Object.entries(c.coverMonths)) {
      if (!months || months.length === 0 || months.some((m) => !Number.isInteger(m) || m < 1 || m > 12)) fail(`crop ${key}: bad cover months for ${group}`);
    }
    for (const url of c.citations) if (!(url in REFERENCES)) fail(`crop ${key}: citation ${url} is not described under REFERENCES`);
    for (const [region, v] of Object.entries(c.marketScoreByRegion ?? {})) {
      if (!isRegion(region) || v < 0 || v > 100) fail(`crop ${key}: bad marketScoreByRegion ${region}=${v}`);
    }
    if (c.waterNeedMm[0] > c.waterNeedMm[1] || c.rootDepthM[0] > c.rootDepthM[1]) fail(`crop ${key}: a [low, high] pair is reversed`);
    if (cropKind(c.display) === null) fail(`crop ${key}: display name "${c.display}" has no cropKind`);
  }

  // ---- detection and assumptions
  const hist = (crops: string[], first = 2016) => crops.map((crop, i) => ({ year: first + i, crop }));
  const cs = detectRotation(hist(["Corn", "Soybeans", "Corn", "Soybeans", "Corn", "Soybeans", "Corn", "Soybeans", "Corn", "Soybeans"]));
  if (cs.label !== "Corn → Soybean" || cs.sequence.join() !== "corn,soybean") fail(`detect corn/soy: ${JSON.stringify(cs)}`);
  const wd = detectRotation(hist(["Corn", "Dbl Crop WinWht/Soybeans", "Corn", "Dbl Crop WinWht/Soybeans", "Corn", "Dbl Crop WinWht/Soybeans", "Corn", "Dbl Crop WinWht/Soybeans"]));
  if (wd.label !== "Corn → Wheat / double-crop soybean") fail(`detect wheat/dc soy: ${wd.label}`);
  const wd2 = detectRotation(hist(["wheat/soybean", "corn", "wheat/soybean", "corn", "wheat/soybean", "corn", "wheat/soybean", "corn"]));
  if (wd2.label !== "Corn → Wheat / double-crop soybean" && wd2.label !== "Wheat / double-crop soybean → Corn") fail(`detect wheat/soy key: ${wd2.label}`);
  const mixed = detectRotation(hist(["Corn", "Developed/Open Space", "Soybeans", "Corn", "Developed/Low Intensity", "Soybeans", "Corn", "Soybeans"]));
  if (mixed.sequence.length === 0) fail("detect: non-crop years should be ignored, not erase the rotation");
  if (detectRotation(hist(["Developed/Open Space", "Forest", "Developed/Low Intensity", "Open Water"])).sequence.length !== 0) fail("detect: no cropland should give an empty sequence");
  if (detectRotation(hist(["Pasture/Grass", "Grassland/Pasture", "Pasture/Grass", "Grassland/Pasture"])).label !== "Pasture or hay") fail("detect: pasture");
  if (detectRotation([]).sequence.length !== 0) fail("detect: empty history");
  if (detectRotation(hist(["Corn", "Corn", "Corn", "Corn", "Corn", "Corn"])).label !== "Continuous corn") fail("detect: continuous corn");
  const ah = assumedHistory("cornbelt", 2016, 2025);
  const wantNote = "Assumed corn → soybean, the usual Corn Belt rotation: no field-level crop record was available for this point.";
  if (ah.note !== wantNote) fail(`assumedHistory note: ${ah.note}`);
  if (ah.history.length !== 10 || ah.rotation.sequence.join() !== "corn,soybean") fail(`assumedHistory shape: ${JSON.stringify(ah.rotation)}`);
  // The generic temperate fallback is a cereal rotation, not the Corn Belt's maize and soybean.
  const temperateAssumed = assumedHistory("temperate", 2016, 2025);
  if (temperateAssumed.rotation.sequence.join() !== "wheat,maize" || temperateAssumed.rotation.label !== "Wheat → Maize") {
    fail(`assumedHistory temperate: ${JSON.stringify(temperateAssumed.rotation)}`);
  }
  if (!temperateAssumed.note.startsWith("Assumed wheat → maize, a common cereal rotation on temperate cropland")) fail(`assumedHistory temperate note: ${temperateAssumed.note}`);
  for (const r of REGIONS) {
    const a = assumedHistory(r, 2016, 2025);
    if (a.history.length !== 10 || a.rotation.sequence.length === 0 || !a.note.startsWith("Assumed ") || !a.note.endsWith("for this point.")) fail(`assumedHistory(${r}) is malformed`);
  }
  const cm = coverMonthsForRotation(["corn", "soybean"], "piedmont", 0);
  if (cm.cover.length !== 12 || cm.bareMonths.length === 0 || !cm.cover.every((c) => ["bare", "partial", "crop"].includes(c))) fail("coverMonthsForRotation shape");
  if (coverMonthsForRotation(["hay"], "piedmont", 0).cover.some((c) => c !== "crop")) fail("coverMonthsForRotation: hay covers every month");
  if (coverMonthsForRotation(["cereal rye", "corn"], "piedmont", 0).bareMonths.length >= cm.bareMonths.length + 1) fail("coverMonthsForRotation: a rye cover should not add bare months");
  const pw = plantingWindows("cornbelt", 0);
  if (pw.length < 5 || !pw.every((w) => /^\d\d-\d\d$/.test(w.plantFrom) && /^\d\d-\d\d$/.test(w.plantBy))) fail("plantingWindows shape");

  // ---- strategies and scenarios for every region
  for (const region of REGIONS) {
    const shift = region === "temperate" ? 6 : region === "tropical" ? 3 : 0;
    const assumed = assumedHistory(region, 2016, 2025).rotation;
    const currents: { name: string; current: { label: string; sequence: string[] } }[] = [
      { name: "assumed", current: assumedHistory(region, 2016, 2025).rotation },
      { name: "empty", current: { label: "", sequence: [] } },
      { name: "hay", current: { label: "Hay every year", sequence: ["hay"] } },
      { name: "corn-continuous", current: { label: "Continuous corn", sequence: [region === "dry-corridor" || region === "tropical" || region === "choluteca" ? "maize" : "corn"] } },
      { name: "unknown-crop", current: { label: "Peanuts → Corn", sequence: ["peanuts", "corn"] } },
    ];
    for (const withClimate of [true, false]) {
      for (const withHistory of [true, false]) {
        for (const c of currents) {
          const label = `${region} climate=${withClimate} history=${withHistory} current=${c.name}`;
          let result: ReturnType<typeof buildRotationAnalysis>;
          try {
            result = buildRotationAnalysis({ metrics: metricsFor(region, withClimate, withHistory), current: c.current });
          } catch (e) {
            fail(`${label}: threw ${(e as Error).message}`);
            continue;
          }
          checkStrategies(label, result.strategies, region, shift, fail);
          checkScenarios(label, result.strategies, result.scenarios, fail);
          if (!withClimate) {
            const gaps = result.strategies.flatMap((s) => s.gaps).join(" ");
            if (!/Missing field data/.test(gaps)) fail(`${label}: no climate record but no "Missing field data" gap`);
          }
          if (!withHistory && !result.strategies.every((s) => s.gaps.some((g) => /assumption|assumed/i.test(g)))) {
            fail(`${label}: no crop record but a card does not say the rotation is assumed`);
          }
        }
      }
    }
    // The assumed rotation must be a real catalog entry or be added as "current".
    const base = candidatesFor(region, assumed);
    if (base.length < 3 && region !== "choluteca") fail(`${region}: only ${base.length} candidates`);
    for (const cand of base) {
      if (cand.checkLocally.length === 0 || cand.benefits.length === 0 || cand.gaps.length === 0) fail(`${region} / ${cand.id}: a candidate has an empty benefits, gaps or checkLocally list`);
    }
  }

  // ---- a sequence with fallow years reads back as the same cycle it was written from
  for (const region of REGIONS) {
    for (const cand of candidatesFor(region, assumedHistory(region, 2016, 2025).rotation)) {
      if (!cand.sequence.includes("fallow year")) continue;
      const back = sequenceToYears(cand.sequence, region).years;
      if (!sameCycle(back, cand.years)) fail(`${region} / ${cand.id}: sequence reads back as ${JSON.stringify(back)}, not ${JSON.stringify(cand.years)}`);
    }
  }

  // ---- sample regions behave differently (the model is not region-blind)
  const dry = buildRotationAnalysis({ metrics: metricsFor("plains", true, true), current: { label: "Wheat every year", sequence: ["wheat"] } });
  const wet = buildRotationAnalysis({ metrics: metricsFor("delta", true, true), current: { label: "Soybean every year", sequence: ["soybean"] } });
  if (dry.strategies.map((s) => s.id).join() === wet.strategies.map((s) => s.id).join()) fail("plains and delta produced the same strategies");

  return failures;
}
