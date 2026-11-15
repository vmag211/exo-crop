// Saved answers for a live field: four short answers (at most 80 words each) built ONLY from the numbers
// the analysis computed, so the Ask view has something true to show with no model and no network.
//
//   1. "Why is <top strategy> ranked first?"   from rankStrategies(strategies, DEFAULT_PRIORITIES)
//   2. "When should I plant <crop>?"           from the 14 planting days
//   3. "How sure is this?"                      from which services answered and what was assumed
//   4. "What if I can't irrigate?"             from the water scores and the dry-spell share
//
// Pure: no I/O, no clock. Grower-facing words ("your field"). Every sentence is dropped, never cut in the middle,
// when the answer would pass the word limit.

import type { Region } from "../regions";
import { REGION_LABEL } from "../regions";
import { DEFAULT_PRIORITIES, rankStrategies, type RankedStrategy } from "../ranking";
import type { Planting, SavedAnswer, ScoreKey, Source, Strategy } from "../types";
import type { ClimateSummary } from "./analysis";
import { MONTH_LONG, lengthText, monthDayWords } from "./analysis/format";
import type { PlantingMeta } from "./planting";

/** The longest an answer may be, in words. */
export const MAX_ANSWER_WORDS = 80;

export type AnswerInputs = {
  strategies: Strategy[];
  planting: Planting;
  plantingMeta: PlantingMeta;
  /** The climate summary, or null when NASA POWER gave too little for one. */
  summary: ClimateSummary | null;
  region: Region;
  /** US field: lengths read in inches. */
  us: boolean;
  /** Fields in this region are normally irrigated, so the scores assume it. */
  irrigated: boolean;
  /** 1-12, the crop-season months of this place (the dry-spell share is read over them). */
  growingMonths: number[];
  /** The crop history is the region's typical rotation, not a record of this field. */
  cropHistoryAssumed: boolean;
  bareMonthsBasis: "satellite" | "crop-calendar";
  /** Plain names of the services that gave nothing for this place ("the USDA soil survey", ...), without the climate record (it has its own sentence). */
  missing: string[];
  /** The source of each input that answered; null when it did not. `climate` is always set (it is cited even when it failed). */
  sources: {
    climate: Source;
    forecast: Source | null;
    soil: Source | null;
    slope: Source | null;
    cover: Source | null;
    cropHistory: Source | null;
  };
};

const SCORE_LABEL: Record<ScoreKey, string> = {
  water: "water use",
  soil: "soil building",
  erosion: "erosion cover",
  nitrogen: "nitrogen",
  pests: "pest-cycle break",
  climateFit: "heat and frost fit",
  market: "market",
};

const SCORE_KEYS = Object.keys(SCORE_LABEL) as ScoreKey[];

const wordCount = (s: string): number => s.trim().split(/\s+/).filter(Boolean).length;

/** Join sentences in priority order while the answer stays within the word limit; the first one is always kept. */
function joinWithin(sentences: (string | null | false | undefined)[], max = MAX_ANSWER_WORDS): string {
  const out: string[] = [];
  let used = 0;
  for (const s of sentences) {
    if (!s) continue;
    const n = wordCount(s);
    if (out.length === 0 || used + n <= max) {
      out.push(s.trim());
      used += n;
    }
  }
  return out.join(" ");
}

function dedupeSources(list: (Source | null | undefined)[], max = 4): Source[] {
  const seen = new Set<string>();
  const out: Source[] = [];
  for (const s of list) {
    if (!s) continue;
    const key = `${s.dataset}|${s.url}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
    if (out.length >= max) break;
  }
  return out;
}

const pct = (share: number): number => Math.round(Math.max(0, Math.min(1, share)) * 100);

// ---------------------------------------------------------------- 1. ranking

function rankingAnswer(inputs: AnswerInputs): SavedAnswer {
  const ranked = rankStrategies(inputs.strategies, DEFAULT_PRIORITIES);
  const top = ranked[0];
  const current: RankedStrategy | undefined = ranked.find((s) => s.isCurrent);
  if (!top) {
    return {
      question: "Why is this rotation ranked first?",
      answer: "No rotations could be compared for this field, so nothing is ranked yet.",
      sources: dedupeSources([inputs.sources.climate]),
    };
  }

  const diff = (a: RankedStrategy, b: RankedStrategy): { key: ScoreKey; delta: number }[] =>
    SCORE_KEYS.map((key) => ({ key, delta: a.effectiveScores[key] - b.effectiveScores[key] }));
  const line = (a: RankedStrategy, b: RankedStrategy, key: ScoreKey) =>
    `${SCORE_LABEL[key]} (${a.effectiveScores[key]} against ${b.effectiveScores[key]})`;

  let sentences: (string | false)[];
  if (current && top.id !== current.id) {
    const gains = diff(top, current)
      .filter((d) => d.delta >= 3)
      .sort((x, y) => y.delta - x.delta)
      .slice(0, 2);
    const loss = diff(top, current)
      .filter((d) => d.delta <= -3)
      .sort((x, y) => x.delta - y.delta)[0];
    sentences = [
      `With balanced priorities, ${top.name} fits your field best: ${top.fit} out of 100, against ${current.fit} for your current ${current.name}.`,
      gains.length > 0
        ? `It scores higher on ${gains.map((g) => line(top, current, g.key)).join(" and ")}.`
        : "Its scores are within a few points of your current rotation's on every measure.",
      !!loss && `It gives up some ${line(top, current, loss.key)}.`,
      "Each score runs 0 to 100, higher is better, and comes from your field's climate, soil and cover data.",
      "Ask your extension agent whether it fits your equipment and market.",
    ];
  } else {
    const alt = ranked.find((s) => s.id !== top.id);
    const strongest = SCORE_KEYS.map((key) => ({ key, value: top.effectiveScores[key] }))
      .sort((x, y) => y.value - x.value)
      .slice(0, 2);
    const ahead = alt
      ? diff(alt, top)
          .filter((d) => d.delta >= 3)
          .sort((x, y) => y.delta - x.delta)[0]
      : undefined;
    sentences = [
      `With balanced priorities, your current rotation, ${top.name}, already fits your field best: ${top.fit} out of 100.`,
      `It is strongest on ${strongest.map((s) => `${SCORE_LABEL[s.key]} (${s.value})`).join(" and ")}.`,
      !!alt &&
        `The closest alternative, ${alt.name}, scores ${alt.fit}${ahead ? `, ahead on ${line(alt, top, ahead.key)}` : ""}.`,
      "Each score runs 0 to 100, higher is better, and comes from your field's climate, soil and cover data.",
    ];
  }

  return {
    question: `Why is ${top.name} ranked first?`,
    answer: joinWithin(sentences),
    sources: dedupeSources([...top.evidence.map((e) => e.source), inputs.sources.climate]),
  };
}

// ---------------------------------------------------------------- 2. planting

function plantingAnswer(inputs: AnswerInputs): SavedAnswer {
  const { planting, plantingMeta, sources } = inputs;
  const question = `When should I plant ${planting.crop}?`;
  const climateSources = dedupeSources([sources.forecast, sources.climate, sources.soil]);
  // No usual window open in these days: say so first, so the crop named in the question is never read as in season.
  const windowSentence = plantingMeta.inWindow
    ? null
    : (plantingMeta.windowNote ?? "No usual planting window is on file for this place, so the days are rated for rain risk only.");

  if (plantingMeta.engine === "none") {
    return {
      question,
      answer: joinWithin([
        windowSentence,
        "There is not enough rainfall record or forecast for this place to rate planting days, so no day looks better than another.",
        `Ask your local extension office when growers here usually sow ${planting.crop}.`,
      ]),
      sources: climateSources,
    };
  }

  const best = planting.days.find((d) => d.date === planting.bestDate) ?? planting.days[0];
  const low = planting.days.filter((d) => d.level === "low").length;
  const total = planting.days.length;
  const date = monthDayWords(best.date.slice(5));
  const sentences = [
    windowSentence,
    `Your best day in the next ${total} is ${date}, with ${best.level} dry-spell risk (modelled at about ${pct(best.risk)}%).`,
    best.reasons[0] ? `Main reason: ${best.reasons[0]}` : null,
    `${low} of the ${total} days are rated low risk.`,
    plantingMeta.engine === "forecast-only"
      ? "Ratings rest on the 16-day forecast alone."
      : plantingMeta.forecastUsed
        ? "Ratings blend past seasons with the 16-day forecast."
        : "Ratings use past seasons only, because no forecast reached these days.",
  ];
  return { question, answer: joinWithin(sentences), sources: climateSources };
}

// ---------------------------------------------------------------- 3. how sure

function sureAnswer(inputs: AnswerInputs): SavedAnswer {
  const { summary, missing, cropHistoryAssumed, bareMonthsBasis, us, region, sources } = inputs;
  const sentences: (string | false | null)[] = [
    summary === null
      ? "NASA POWER rain and temperature are missing or too short for this place, so the climate checks say Not enough data and the cards use typical regional values."
      : "Rain, heat and frost come from NASA POWER, a grid about 50 km wide, so your field can differ from it.",
    missing.length > 0 &&
      `No data came back for ${listWords(missing)}; typical regional values (${REGION_LABEL[region]}) stand in.`,
    cropHistoryAssumed
      ? "Your crop history is assumed, not recorded, so the comparison with your current rotation may be off."
      : "Your crop history comes from USDA crop maps, which can misread a crop in a single year.",
    !us && "Soil values are typical ones: the USDA soil survey covers the United States only.",
    bareMonthsBasis === "satellite"
      ? "Bare months come from NASA MODIS satellite greenness."
      : "Satellite greenness did not come back, so bare months follow the usual crop calendar.",
    "Analysed automatically from public data; not checked by hand.",
  ];
  return {
    question: "How sure is this?",
    answer: joinWithin(sentences),
    sources: dedupeSources([sources.climate, sources.cover, sources.cropHistory, sources.slope, sources.soil], 5),
  };
}

function listWords(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

// ---------------------------------------------------------------- 4. irrigation

function irrigationAnswer(inputs: AnswerInputs): SavedAnswer {
  const { strategies, summary, irrigated, us, growingMonths, sources } = inputs;
  const units = us ? "us" : "metric";
  const current = strategies.find((s) => s.isCurrent);
  const bestWater = strategies.reduce<Strategy | null>(
    (best, s) => (best === null || s.scores.water > best.scores.water ? s : best),
    null,
  );
  const water =
    bestWater &&
    (current && current.id !== bestWater.id
      ? `Water-use scores run 0 to 100: ${bestWater.name} scores ${bestWater.scores.water}, your current ${current.name} ${current.scores.water}.`
      : `Water-use scores run 0 to 100: your current ${bestWater.name} scores ${bestWater.scores.water}.`);

  let sentences: (string | false | null | undefined)[];
  if (summary === null) {
    sentences = [
      "Too little rain record came back to measure dry spells for this place, so I cannot say how much irrigation matters here.",
      water,
      "The scores use typical values for the region.",
    ];
  } else {
    // The growing month with the highest share of years that have a 10+ day dry spell.
    const worst = growingMonths.reduce<number | null>(
      (best, m) =>
        best === null || summary.drySpellShareByMonth[m - 1] > summary.drySpellShareByMonth[best - 1] ? m : best,
      null,
    );
    const worstText =
      worst === null || summary.drySpellShareByMonth[worst - 1] <= 0
        ? ""
        : `, worst in ${MONTH_LONG[worst - 1]} (${pct(summary.drySpellShareByMonth[worst - 1])}% of years)`;
    const dry = `A dry spell of 10 or more days in a row touches about ${pct(summary.dryShare)}% of growing-season months here${worstText}, and the growing season brings about ${lengthText(summary.growingRainMm, units)} of rain.`;
    sentences = irrigated
      ? [
          "Fields in this region are usually irrigated, and the water scores assume it.",
          dry,
          "Without irrigation, expect much more water stress than the scores show.",
          water,
        ]
      : [
          "These scores already assume no irrigation.",
          dry,
          water,
          summary.dryShare >= 0.3 &&
            "With dry spells this common, the rotations with the higher water score are the safer bet.",
        ];
  }
  return {
    question: "What if I can't irrigate?",
    answer: joinWithin(sentences),
    sources: dedupeSources([sources.climate, sources.soil]),
  };
}

// ---------------------------------------------------------------- public

/** The four saved answers for a live field. Each is at most 80 words and cites the services it rests on. */
export function buildSavedAnswers(inputs: AnswerInputs): SavedAnswer[] {
  return [rankingAnswer(inputs), plantingAnswer(inputs), sureAnswer(inputs), irrigationAnswer(inputs)];
}
