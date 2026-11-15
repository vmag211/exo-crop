// Self-test for the planting calendar. It runs on a deterministic synthetic climate (a seeded sine
// model, no random numbers, no clock), so it needs no network and gives the same answer every time.
// runSelfTest() returns one line per failed check: an empty list means every check passed.

import { dryLabel } from "./baseline";
import { extraterrestrialRadiation, hargreavesEt0, stepBucket } from "./bucket";
import { dayToIso, isoToDay } from "./calendar";
import type { ForecastDaily } from "./forecast";
import { buildPlanting, buildPlantingDetailed, chooseCrop, levelFor, noWindowSentence, type ClimateDaily, type PlantingInput } from "./planting";
import { regionFor } from "../../regions";
import type { Planting } from "../../types";
import { buildSavedAnswers } from "../answers";
import { plantingWindows } from "../rotation";

/** A repeatable number in [0, 1) from an index and a salt (the sine hash used in shaders). */
function unit(i: number, salt: number): number {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** Daily climate from `startIso` to `endIso`: a wet season peaking around `peakDoy`, a warm season, a soil that follows the rain. */
export function syntheticClimate(startIso: string, endIso: string, peakDoy: number, withWetness = true): ClimateDaily {
  const first = isoToDay(startIso) as number;
  const last = isoToDay(endIso) as number;
  const out: ClimateDaily = { dates: [], precipMm: [], tmaxC: [], tminC: [], rootWetness: [] };
  let ema = 0;
  for (let day = first; day <= last; day++) {
    const i = day - first;
    const doy = ((day % 365) + 365) % 365;
    const pWet = 0.3 + 0.25 * Math.cos((2 * Math.PI * (doy - peakDoy)) / 365);
    const rain = unit(i, 1) < pWet ? 1 + 24 * unit(i, 2) ** 2 : 0;
    ema = ema * 0.88 + rain;
    const tmax = 27 + 7 * Math.sin((2 * Math.PI * (doy - 100)) / 365) + 3 * (unit(i, 3) - 0.5);
    out.dates.push(dayToIso(day));
    out.precipMm.push(Math.round(rain * 10) / 10);
    out.tmaxC.push(Math.round(tmax * 10) / 10);
    out.tminC.push(Math.round((tmax - 8 - 2 * unit(i, 4)) * 10) / 10);
    out.rootWetness.push(withWetness ? Math.round((ema / (ema + 15)) * 1000) / 1000 : null);
  }
  return out;
}

/** A forecast of `n` days from `startIso`. `rain` gives the rain for day k, mm. */
export function syntheticForecast(startIso: string, n: number, rain: (k: number) => number): ForecastDaily {
  const first = isoToDay(startIso) as number;
  const out: ForecastDaily = { dates: [], precipMm: [], et0Mm: [], tmaxC: [], tminC: [] };
  for (let k = 0; k < n; k++) {
    out.dates.push(dayToIso(first + k));
    out.precipMm.push(rain(k));
    out.et0Mm.push(3 + unit(k, 5));
    out.tmaxC.push(30 + 5 * unit(k, 6));
    out.tminC.push(20 + 3 * unit(k, 7));
  }
  return out;
}

const WINDOWS = [
  { crop: "sorghum", plantFrom: "08-15", plantBy: "09-30" },
  { crop: "beans", plantFrom: "11-10", plantBy: "12-15" },
];

export function runSelfTest(): string[] {
  const failures: string[] = [];
  const check = (ok: boolean, message: string) => {
    if (!ok) failures.push(message);
  };

  const climate = syntheticClimate("2000-01-01", "2026-11-10", 250);
  const START = "2026-11-15";
  const forecast = syntheticForecast("2026-11-14", 16, (k) => (unit(k, 9) < 0.4 ? 2 + 10 * unit(k, 10) : 0));
  const base: PlantingInput = {
    lat: 13.3,
    startDate: START,
    climate,
    capacityMm: 120,
    forecast,
    windows: WINDOWS,
    preferredCrop: null,
    us: false,
  };

  /** Checks every contract in the brief on one Planting. */
  const checkPlanting = (label: string, p: Planting, input: PlantingInput, opts: { allUnrated?: boolean } = {}) => {
    const first = isoToDay(input.startDate) as number;
    check(p.days.length === 14, `${label}: expected 14 days, got ${p.days.length}`);
    p.days.forEach((d, k) => {
      const where = `${label} day ${k + 1}`;
      check(d.date === dayToIso(first + k), `${where}: date ${d.date} is not consecutive`);
      check(Number.isFinite(d.risk) && d.risk >= 0 && d.risk <= 1, `${where}: risk ${d.risk} is not between 0 and 1`);
      check(Math.abs(d.risk * 100 - Math.round(d.risk * 100)) < 1e-9, `${where}: risk ${d.risk} has more than 2 decimals`);
      const unrated = d.reasons.length === 1 && d.reasons[0] === "Not enough data to rate this day.";
      if (unrated) check(d.risk === 0.5 && d.level === "medium", `${where}: an unrated day must be 0.5 / medium`);
      else check(d.level === levelFor(d.risk), `${where}: level ${d.level} does not match risk ${d.risk}`);
      check(d.reasons.length >= 1 && d.reasons.length <= 3, `${where}: ${d.reasons.length} reasons`);
      for (const r of d.reasons) {
        check(r.trim().length > 0, `${where}: empty reason`);
        check(!/NaN|undefined|null|Infinity/.test(r), `${where}: bad number in reason "${r}"`);
        const metric = input.us ? /\d (in|°F)\b|\d °F/ : /\d (mm|°C)\b|\d °C/;
        const wrong = input.us ? /\d (mm|°C)\b|\d °C/ : /\d in\b|\d °F/;
        if (/About .* of rain is forecast|under .* a day|Hot days/.test(r)) {
          check(metric.test(r), `${where}: reason has no unit in the right system: "${r}"`);
          check(!wrong.test(r), `${where}: reason uses the wrong unit system: "${r}"`);
        }
      }
    });
    const rated = p.days.filter((d) => !(d.reasons.length === 1 && d.reasons[0] === "Not enough data to rate this day."));
    const range = p.days.map((d) => d.date);
    check(range.includes(p.bestDate), `${label}: bestDate ${p.bestDate} is outside the 14 days`);
    const lowest = (rated.length > 0 ? rated : p.days).reduce((a, b) => (b.risk < a.risk ? b : a));
    check(p.bestDate === lowest.date, `${label}: bestDate ${p.bestDate} is not the first lowest-risk day (${lowest.date})`);
    if (opts.allUnrated) check(rated.length === 0, `${label}: every day should be unrated`);
    const b = p.bucket;
    for (const [key, v] of Object.entries(b)) {
      check(Number.isInteger(v), `${label}: bucket.${key} = ${v} is not an integer`);
    }
    check(b.currentPct >= 0 && b.currentPct <= 100 && b.plantLinePct >= 0 && b.plantLinePct <= 100, `${label}: bucket percentages out of range`);
    check(b.capacityMm > 0 && b.forecastMm >= 0, `${label}: bucket depths out of range`);
    check(p.modelNote.trim().length > 0 && !/NaN|undefined|null/.test(p.modelNote), `${label}: bad modelNote "${p.modelNote}"`);
    check(typeof p.crop === "string" && p.crop.length > 0, `${label}: no crop`);
  };

  // 1. Climate and forecast, soil survey given, SI units.
  const a = buildPlanting(base);
  checkPlanting("full", a, base);
  check(a.modelNote.includes("Look-alike seasons") && a.modelNote.includes("blended with the 16-day forecast"), "full: note should name the method and the forecast");
  check(a.modelNote.includes("No trained model is available for this place."), "full: note should say no trained model");
  check(!a.modelNote.includes("typical value"), "full: capacity was given, so the note must not call it typical");
  check(a.bucket.capacityMm === 120, `full: capacity should be 120, got ${a.bucket.capacityMm}`);
  check(a.crop === "beans", `full: beans open on 10 Nov, expected beans, got ${a.crop}`);
  check(JSON.stringify(buildPlanting(base)) === JSON.stringify(a), "full: two runs gave different answers");
  const detail = buildPlantingDetailed(base);
  check(detail.meta.engine === "look-alike" && detail.meta.forecastUsed, "full: meta should say look-alike with forecast");
  check(detail.meta.soilWater === "reading", `full: soil should come from a reading, got ${detail.meta.soilWater}`);

  // 2. No forecast, no soil survey, US units.
  const noForecast: PlantingInput = { ...base, forecast: null, capacityMm: null, us: true, windows: [{ crop: "wheat", plantFrom: "03-01", plantBy: "04-01" }] };
  const b = buildPlanting(noForecast);
  checkPlanting("no forecast", b, noForecast);
  check(b.bucket.capacityMm === 150, `no forecast: capacity should default to 150, got ${b.bucket.capacityMm}`);
  check(b.modelNote.includes("Soil water capacity is a typical value: no soil survey here."), "no forecast: default capacity must be said");
  check(b.modelNote.includes("No forecast was available"), "no forecast: note must say so");
  check(
    b.modelNote.startsWith("No planting window for wheat is open in these 14 days; it usually opens around March 1. The days are rated for rain risk only."),
    `no forecast: the no-window sentence should come first, got "${b.modelNote.slice(0, 140)}"`,
  );
  check(!buildPlantingDetailed(noForecast).meta.inWindow && buildPlantingDetailed(noForecast).meta.windowNote !== null, "no forecast: meta should say no window is open");
  check(b.bucket.forecastMm === 0, "no forecast: forecastMm should be 0");

  // 3. A dry forecast makes the dry spell show up.
  const dry: PlantingInput = { ...base, forecast: syntheticForecast("2026-11-14", 16, () => 0) };
  const d = buildPlanting(dry);
  checkPlanting("dry forecast", d, dry);
  check(d.days[0].reasons.some((r) => r.includes("dry days in a row")), "dry forecast: reasons should name the dry run");
  check(d.days[0].risk >= 0.35 && d.days[0].level === "high", `dry forecast: day 1 should be high, got ${d.days[0].risk} ${d.days[0].level}`);
  const wet: PlantingInput = { ...base, forecast: syntheticForecast("2026-11-14", 16, () => 12) };
  const w = buildPlanting(wet);
  checkPlanting("wet forecast", w, wet);
  check(w.days[0].risk < d.days[0].risk, "wet forecast: risk should be lower than with a dry forecast");
  check(w.days[0].reasons.some((r) => r.includes("rain is forecast")), "wet forecast: reasons should mention forecast rain");
  const wetUs = buildPlanting({ ...wet, us: true });
  checkPlanting("wet forecast us", wetUs, { ...wet, us: true });

  // 4. Forecast only.
  const fcOnly: PlantingInput = { ...base, climate: null };
  const f = buildPlanting(fcOnly);
  checkPlanting("forecast only", f, fcOnly);
  check(f.modelNote.startsWith("Forecast only"), "forecast only: note should say so first");
  check(buildPlantingDetailed(fcOnly).meta.engine === "forecast-only", "forecast only: meta engine");
  // The forecast starts on 21 Nov. A sowing day is rated from the forecast of the days AFTER it, so
  // 15-19 Nov (whose next day, 16-20 Nov, is not covered) are unrated and 20 Nov on is rated.
  const late: PlantingInput = { ...fcOnly, forecast: syntheticForecast("2026-11-21", 16, (k) => (k % 3 === 0 ? 8 : 0)) };
  const l = buildPlanting(late);
  checkPlanting("forecast starts late", l, late);
  const unratedDay = (x: Planting["days"][number]) => x.risk === 0.5 && x.level === "medium" && x.reasons[0] === "Not enough data to rate this day.";
  check(l.days.slice(0, 5).every(unratedDay), "forecast starts late: the first 5 days should be unrated");
  check(l.days.slice(5).every((x) => !unratedDay(x)), "forecast starts late: the rest should be rated");
  check(l.bestDate >= "2026-11-20", `forecast starts late: bestDate ${l.bestDate} must be a rated day`);
  check(l.modelNote.includes("5 days the forecast does not reach are not rated."), "forecast starts late: note should count the unrated days");
  // A forecast that does not reach the 14 days at all is not used, and the note says so.
  const far: PlantingInput = { ...base, forecast: syntheticForecast("2027-02-01", 16, () => 0) };
  const fa = buildPlantingDetailed(far);
  checkPlanting("forecast out of reach", fa.planting, far);
  check(!fa.meta.forecastUsed && fa.planting.modelNote.includes("The forecast does not reach these days"), "forecast out of reach: note should say the forecast is not used");
  check(fa.planting.bucket.forecastMm === 0, "forecast out of reach: forecastMm should be 0");

  // 5. Climate only (forecast absent) with no wetness record: soil water from recent weather.
  const noWet: PlantingInput = { ...base, forecast: null, climate: syntheticClimate("2000-01-01", "2026-11-10", 250, false) };
  const nw = buildPlantingDetailed(noWet);
  checkPlanting("no wetness", nw.planting, noWet);
  check(nw.meta.soilWater === "recent-weather", `no wetness: soil should be estimated from recent weather, got ${nw.meta.soilWater}`);
  check(nw.planting.bucket.plantLinePct === 40, `no wetness: the default planting line is 40%, got ${nw.planting.bucket.plantLinePct}`);

  // 6. A wetness reading that is more than 10 days old is replaced by past years' level.
  const stale: PlantingInput = { ...base, climate: syntheticClimate("2000-01-01", "2026-10-20", 250) };
  const st = buildPlantingDetailed(stale);
  checkPlanting("stale", st.planting, stale);
  check(st.meta.soilWater === "past-years", `stale: soil should start from past years, got ${st.meta.soilWater}`);
  check(st.planting.modelNote.includes("more than 10 days old"), "stale: note should say the reading is old");

  // 7. Nothing at all.
  const none: PlantingInput = { ...base, climate: null, forecast: null };
  const n = buildPlanting(none);
  checkPlanting("nothing", n, none, { allUnrated: true });
  check(n.days.every((x) => x.risk === 0.5 && x.level === "medium" && x.reasons.length === 1), "nothing: every day should be 0.5 / medium with one reason");
  check(n.modelNote.includes("Not enough data to rate planting days here"), "nothing: note should say so plainly");
  check(n.bestDate === "2026-11-15", "nothing: bestDate should be the first day");

  // 8. A start date inside the record (historical) still works.
  const past: PlantingInput = { ...base, startDate: "2019-05-01", forecast: null };
  checkPlanting("historical start", buildPlanting(past), past);

  // 9. A bad start date is a programming error and says so.
  let threw = false;
  try {
    buildPlanting({ ...base, startDate: "2026-13-40" });
  } catch {
    threw = true;
  }
  check(threw, "a bad startDate should throw");

  // 10. Crop choice.
  const wins = [
    { crop: "maize", plantFrom: "05-01", plantBy: "06-15" },
    { crop: "sorghum", plantFrom: "08-10", plantBy: "09-10" },
    { crop: "beans", plantFrom: "11-10", plantBy: "01-15" },
  ];
  const pick = (start: string, preferred?: string) => chooseCrop(wins, start, preferred);
  check(pick("2026-11-15").crop === "beans" && pick("2026-11-15").inWindow, "chooseCrop: a window running over the new year should contain 15 Nov");
  check(pick("2027-01-05").crop === "beans" && pick("2027-01-05").inWindow, "chooseCrop: the same window should contain 5 Jan");
  check(pick("2026-05-20", "sorghum").crop === "maize", "chooseCrop: a preferred crop that is not in window is not chosen");
  check(pick("2026-08-20", "SORGHUM").crop === "sorghum", "chooseCrop: the preferred crop is chosen when in window, ignoring case");
  check(pick("2026-06-10").crop === "maize" && pick("2026-06-10").inWindow, "chooseCrop: maize overlaps 10-23 Jun");
  const gap = pick("2026-07-01");
  check(gap.crop === "sorghum" && !gap.inWindow, `chooseCrop: sorghum opens next after 1 Jul, got ${gap.crop} ${gap.inWindow}`);
  check(gap.opensOn === isoToDay("2026-08-10"), `chooseCrop: sorghum opens 10 Aug, got ${gap.opensOn}`);
  const wrapGap = pick("2026-02-01");
  check(wrapGap.crop === "maize" && !wrapGap.inWindow, `chooseCrop: maize opens next after 1 Feb, got ${wrapGap.crop}`);
  const best = chooseCrop(
    [
      { crop: "a", plantFrom: "2026-11-10", plantBy: "2026-11-16" },
      { crop: "b", plantFrom: "2026-11-14", plantBy: "2026-12-31" },
    ],
    "2026-11-12",
  );
  check(best.crop === "b" && best.inWindow, `chooseCrop: b overlaps the 14 days most, got ${best.crop}`);
  check(chooseCrop([], "2026-11-15", "rye").crop === "rye", "chooseCrop: with no windows the preferred crop is kept");
  const unreadable = chooseCrop([{ crop: "oats", plantFrom: "autumn", plantBy: "winter" }], "2026-11-15");
  check(unreadable.crop === "oats" && !unreadable.inWindow, "chooseCrop: unreadable window dates keep the crop but claim no window");
  const unreadableNote = buildPlanting({ ...base, windows: [{ crop: "oats", plantFrom: "autumn", plantBy: "winter" }] }).modelNote;
  check(!unreadableNote.includes("No planting window for"), "unreadable windows must not produce a no-window claim");
  check(buildPlantingDetailed({ ...base, windows: [{ crop: "oats", plantFrom: "autumn", plantBy: "winter" }] }).meta.windowNote === null, "unreadable windows: no windowNote");
  // A window open in the 14 days gives no no-window sentence and no windowNote.
  check(detail.meta.windowNote === null && !a.modelNote.includes("No planting window for"), "full: beans are in window, so no no-window sentence");
  check(buildPlantingDetailed(base).meta.windowNote === null && buildPlantingDetailed(base).meta.inWindow, "full: meta windowNote null and inWindow true");
  // A window that opens later is named with its date; one with no later opening gives no date.
  check(noWindowSentence("barley", null) === "No planting window for barley is open in these 14 days. The days are rated for rain risk only.", "noWindowSentence without a date");
  const pastOnly = chooseCrop([{ crop: "rye", plantFrom: "2020-10-01", plantBy: "2020-10-31" }], "2026-11-15");
  check(pastOnly.crop === "rye" && !pastOnly.inWindow && pastOnly.opensOn === null, "chooseCrop: a window that only lay in the past has no opening date");
  check(a.modelNote.includes("under 1 mm of rain a day"), "full: the dry-day threshold should read '1 mm' in SI units");

  // 10b. A Kansas point in mid-November: no US plains window (corn from 16 April, wheat from 16 September) is
  // open, so corn is kept as the crop that opens soonest, but nothing may say or imply it is in season.
  const kansasRegion = regionFor(37.3, -97.4, "US");
  const kansas: PlantingInput = { ...base, lat: 37.3, startDate: "2026-11-16", us: true, windows: plantingWindows(kansasRegion, 0) };
  const ks = buildPlantingDetailed(kansas);
  checkPlanting("kansas", ks.planting, kansas);
  check(kansasRegion === "plains", `kansas: the point should be in the plains region, got ${kansasRegion}`);
  check(ks.planting.crop === "corn" && !ks.meta.inWindow, `kansas: corn opens soonest but is not in window, got ${ks.planting.crop} inWindow=${ks.meta.inWindow}`);
  check(
    ks.planting.modelNote.startsWith("No planting window for corn is open in these 14 days; it usually opens around April 16. The days are rated for rain risk only."),
    `kansas: the note must open with the no-window sentence, got "${ks.planting.modelNote.slice(0, 150)}"`,
  );
  check(!/in season|is in window|usual planting window right now/i.test(ks.planting.modelNote), "kansas: the note must not call corn in season");
  const climateSource = { dataset: "test", provider: "NASA" as const, url: "https://example.invalid/test" };
  const ksAnswers = buildSavedAnswers({
    strategies: [],
    planting: ks.planting,
    plantingMeta: ks.meta,
    summary: null,
    region: kansasRegion,
    us: true,
    irrigated: false,
    growingMonths: [4, 5, 6, 7, 8, 9],
    cropHistoryAssumed: false,
    bareMonthsBasis: "crop-calendar",
    missing: [],
    sources: { climate: climateSource, forecast: null, soil: null, slope: null, cover: null, cropHistory: null },
  });
  const ksWhen = ksAnswers.find((x) => x.question.startsWith("When should I plant"));
  check(
    !!ksWhen && ksWhen.answer.startsWith("No planting window for corn is open in these 14 days; it usually opens around April 16."),
    `kansas: the 'when to plant' answer must start with the no-window sentence, got "${ksWhen?.answer.slice(0, 150)}"`,
  );
  // The same answer for an in-window crop does not carry the sentence.
  const inWhen = buildSavedAnswers({
    strategies: [],
    planting: a,
    plantingMeta: detail.meta,
    summary: null,
    region: "dry-corridor",
    us: false,
    irrigated: false,
    growingMonths: [5, 6, 7, 8, 9, 10],
    cropHistoryAssumed: false,
    bareMonthsBasis: "crop-calendar",
    missing: [],
    sources: { climate: climateSource, forecast: null, soil: null, slope: null, cover: null, cropHistory: null },
  }).find((x) => x.question.startsWith("When should I plant"));
  check(!!inWhen && !inWhen.answer.includes("No planting window for"), "full: an in-window crop must not get the no-window sentence in the answer");

  // 11. The pieces.
  check(isoToDay("2026-02-29") === null && isoToDay("2024-02-29") !== null, "calendar: leap day check");
  check(dayToIso((isoToDay("2026-12-31") as number) + 1) === "2027-01-01", "calendar: new year roll-over");
  check(dayToIso(0) === "1970-01-01", "calendar: day 0 is 1970-01-01");
  const ra = extraterrestrialRadiation(-20, 246);
  check(Math.abs(ra - 32.2) < 0.3, `FAO-56 example 8: Ra at 20 S on 3 September should be about 32.2 MJ/m2/day, got ${ra.toFixed(2)}`);
  const et = hargreavesEt0(35, 200, 32, 20);
  check(et > 3 && et < 8, `Hargreaves: a hot July day at 35 N should be 3-8 mm, got ${et.toFixed(2)}`);
  check(hargreavesEt0(35, 200, 25, 25) === 0, "Hargreaves: no daily temperature range gives no ET");
  check(Number.isFinite(extraterrestrialRadiation(89.9, 172)) && Number.isFinite(extraterrestrialRadiation(-89.9, 172)), "Ra: polar days stay finite");
  check(stepBucket(0.5, 200, 0, 100) === 1 && stepBucket(0.1, 0, 50, 100) === 0, "bucket: stays between empty and full");
  check(stepBucket(0.5, 10, 0, 100) > 0.5 && stepBucket(0.5, 0, 4, 100) < 0.5, "bucket: rain fills and evaporation empties");
  const rain = [0, 0, 5, ...new Array<number>(12).fill(0), 0, ...new Array<number>(30).fill(2)];
  check(dryLabel(rain, 3) === 1, "dryLabel: 12 dry days after day 3 start a dry spell");
  check(dryLabel(new Array<number>(60).fill(3), 5) === 0, "dryLabel: a wet record has no dry spell");
  check(dryLabel(new Array<number>(30).fill(0), 5) === null, "dryLabel: a record too short to tell gives null");

  return failures;
}
