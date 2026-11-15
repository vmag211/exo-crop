"use client";

// Compare rotations (?view=compare): the core screen. It opens with the answer in words (the best
// fit against what you grow now). The six priority sliders (0 to 5), the limit switches and the
// climate chips feed rankStrategies; the cards re-rank live with a 250 ms slide (FLIP) and say why
// each one moved, and each alternative says what changes against what you grow now.
// Choices live in sessionStorage per field so they survive switching views. An active what-if
// scenario (?scenario=, set by the climate chips or the map view) replaces the card scores with
// data/scenarios.json.
//
// Any field can arrive here, including a live one analysed on demand: its strategies may be empty
// (Not enough data, no priorities) or hold only the current rotation (shown with a note), and its
// scenarios may be {} (the climate chips are switched off and say why). The region, units and place
// come from fieldInfo(field), never from the field's id.

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { CompareTwo } from "@/components/compare/CompareTwo";
import {
  BALANCED_WEIGHT,
  CHIPS,
  DEFAULT_CHOICES,
  isDefaultChoices,
  MAX_WEIGHT,
  moveReasons,
  changeSummary,
  parseChoices,
  readChoicesRaw,
  subscribeChoices,
  toPriorities,
  writeChoices,
  type Change,
  type Choices,
} from "@/components/compare/compareState";
import type { RotationBaseline } from "@/components/compare/baseline";
import { PriorityPanel } from "@/components/compare/PriorityPanel";
import { RotationCard } from "@/components/compare/RotationCard";
import { RotationName } from "@/components/shared/RotationName";
import { CLOSE_CALL_POINTS } from "@/components/compare/two/diff";
import { Button } from "@/components/shared/Button";
import { CropLegend } from "@/components/shared/CropSwatch";
import type { CropKind } from "@/components/shared/crops";
import { fieldInfo } from "@/components/shared/fieldMeta";
import { Icon } from "@/components/shared/Icon";
import { fieldHref } from "@/components/shared/nav";
import { NotEnoughData } from "@/components/shared/NotEnoughData";
import { drySpellRisk } from "@/components/shared/riskStrip";
import { hasWhatIfs, isBaseline, scenarioFromParam } from "@/components/shared/scenarios";
import { layoutSeasons, type Region } from "@/components/shared/seasons";
import { SEASON_BARS_NOTE, seasonWindowsNote } from "@/components/shared/SeasonBars";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import type { FieldScenarios, LoadedField } from "@/lib/content";
import { BASELINE_WEIGHT, LIVESTOCK_FORAGE_BONUS, PENALTY, rankStrategies, type RankedStrategy } from "@/lib/ranking";
import type { Glossary, LimitKey, PriorityKey, ScoreKey, Strategy, StrategyScores } from "@/lib/types";

/** `scenarios`: this field's slice of data/scenarios.json (scenarioKey -> strategyId -> scores). */
export type CompareViewProps = { field: LoadedField; scenarios: FieldScenarios; glossary: Glossary };

const SCORE_KEYS: ScoreKey[] = ["water", "soil", "erosion", "nitrogen", "pests", "climateFit", "market"];

/** The market score is built on North Carolina prices (USDA NASS), so outside the Piedmont it is only a rough guide. */
const MARKET_NOTE = "Market score uses North Carolina prices from USDA NASS: treat it as a rough guide here.";

function isScores(v: unknown): v is StrategyScores {
  if (!v || typeof v !== "object") return false;
  return SCORE_KEYS.every((k) => typeof (v as Record<string, unknown>)[k] === "number");
}

function isStrategy(v: unknown): v is Strategy {
  if (!v || typeof v !== "object") return false;
  const s = v as Partial<Strategy>;
  return (
    typeof s.id === "string" &&
    typeof s.name === "string" &&
    Array.isArray(s.sequence) &&
    s.sequence.every((c) => typeof c === "string") &&
    isScores(s.scores)
  );
}

/**
 * Months the satellite saw bare, from the field story's "months" finding; null when it is not on file.
 * The count only counts as measured when the finding carries real monthly greenness (NDVI): without it
 * the count is modelled from the usual crop calendar, so it must not be called a satellite measurement.
 */
function satelliteBareMonths(field: LoadedField): number | null {
  const finding = Array.isArray(field.findings) ? field.findings.find((f) => f?.chart?.kind === "months") : undefined;
  const data = finding?.chart?.data;
  if (!data || typeof data !== "object") return null;
  const ndvi = (data as Record<string, unknown>).ndvi;
  if (!Array.isArray(ndvi) || ndvi.length === 0) return null;
  const n = (data as Record<string, unknown>).bareCount;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 12 ? n : null;
}

/**
 * The seven scores in plain words, from the METHOD block of pipeline/rotation/scoring.py. Income is
 * worded for the region: the USDA NASS prices behind it are North Carolina's, so anywhere but the
 * Piedmont it says so and calls the score a rough guide.
 */
function scoreMeanings(region: Region): { label: string; text: string }[] {
  return [
    {
      label: "Water",
      text: "How little water the crops need and how well they cope with dry spells; lower when a what-if cuts the water supply.",
    },
    {
      label: "Soil",
      text: "How much residue and root material goes back into the soil, how many months living plants cover it and how many years are perennial.",
    },
    {
      label: "Erosion",
      text: "Fewer bare months, especially November to March, weighed against how erosion-prone your field is.",
    },
    {
      label: "Nitrogen",
      text: "Nitrogen that legumes fix and crops scavenge, minus the fertilizer nitrogen the crops need.",
    },
    {
      label: "Pests",
      text: "More kinds of crops and plant families, no repeats of the same crop and a perennial break, minus known pest links such as vetch before soybean.",
    },
    {
      label: "Climate fit",
      text: "How well the crops' heat, drought and frost tolerance match this field's hot days, dry spells and frost dates.",
    },
    {
      label: "Income",
      text:
        region === "piedmont"
          ? "How easy the crops are to sell, from USDA NASS prices in North Carolina, plus extra harvests a year, minus cover-crop costs. Gross revenue, not profit."
          : `How easy the crops are to sell (a rough estimate here, as no local price source is on file), plus extra harvests a year, minus cover-crop costs. Gross revenue, not profit. ${MARKET_NOTE}`,
    },
  ];
}

/** "How is fit worked out?": the seven scores, where the rules come from, then the weights and limits. */
function FitExplainer({ region }: { region: Region }) {
  return (
    <details className="group min-w-0 text-base open:basis-full">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-md text-small font-medium text-teal hover:underline [&::-webkit-details-marker]:hidden">
        <Icon name="info" size={16} />
        How is fit worked out?
        <Icon name="chevronDown" size={16} className="transition-transform duration-150 group-open:rotate-180" />
      </summary>
      <div className="mt-2 flex max-w-[34em] flex-col gap-2.5 rounded-control border border-line bg-paper px-4 py-3.5 text-[15px] leading-snug text-loam shadow-card">
        <p>Each card shows seven scores out of 100. Here is what each one counts:</p>
        <dl className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[14px]">
          {scoreMeanings(region).map((row) => (
            <div key={row.label} className="contents">
              <dt className="font-medium text-loam">{row.label}</dt>
              <dd className="m-0 text-loam-2">{row.text}</dd>
            </div>
          ))}
        </dl>
        <p>
          These are rules written from crop facts (FAO, SARE/NRCS, NC State Extension), not a model fitted to yield
          records. What-ifs change heat, dry-spell and water inputs by simple rules; they are not a climate model.
        </p>
        <p>
          Fit is a weighted blend of the seven scores, out of 100, using your priorities. Each of the six sliders runs
          from 0 to {MAX_WEIGHT}: a priority at {MAX_WEIGHT} counts {MAX_WEIGHT} times as much as one at 1, and a
          priority at 0 is left out. With all six at {BALANCED_WEIGHT}, where they start, every priority counts the
          same. Pests and climate fit always count {BASELINE_WEIGHT === 1 ? "once" : `${BASELINE_WEIGHT} times`}, so
          the basics never drop out.
        </p>
        <p>
          Feed livestock uses a forage score: 100 for hay or pasture, 60 for a cover crop livestock can graze, 20 for
          none.
        </p>
        <p>
          Your limits then take points off rotations that need what you said you lack: {PENALTY.irrigation} for
          irrigation, {PENALTY.specialtyMarket} for a specialty-crop market, {PENALTY.livestockGrazing} for grazing
          without livestock ({PENALTY.livestockHay} for hay), {PENALTY.noTill} for no-till equipment. Keeping
          livestock adds {LIVESTOCK_FORAGE_BONUS} to rotations that grow forage. The rotation you grow now is always
          shown, wherever it ranks.
        </p>
      </div>
    </details>
  );
}

/**
 * One sentence for the what-if banner, built only from the two rankings: who is best in this future
 * against today, or, when the best fit stays, what happens to the fit of what you grow now.
 */
function ScenarioVerdict({ today, future }: { today: readonly RankedStrategy[]; future: readonly RankedStrategy[] }) {
  const todayTop = today[0];
  const top = future[0];
  if (!todayTop || !top) return null;
  if (todayTop.id !== top.id) {
    return (
      <>
        In this future the best fit is <RotationName name={top.name} /> (today: <RotationName name={todayTop.name} />
        ).
      </>
    );
  }
  const was = today.find((r) => r.isCurrent)?.fit;
  const now = future.find((r) => r.isCurrent)?.fit;
  if (was === undefined || now === undefined) {
    return (
      <>
        The best fit stays <RotationName name={top.name} />.
      </>
    );
  }
  const change = now < was ? `falls from ${was} to ${now}` : now > was ? `rises from ${was} to ${now}` : `stays at ${now}`;
  if (top.isCurrent) return <>What you grow now stays the best fit; its fit {change}.</>;
  return (
    <>
      The best fit stays <RotationName name={top.name} />; what you grow now {change}.
    </>
  );
}

const EASE = "cubic-bezier(0.2, 0, 0, 1)";

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function CompareView({ field, scenarios, glossary }: CompareViewProps) {
  const params = useSearchParams();
  const scenarioDef = scenarioFromParam(params.get("scenario"));
  const scenarioActive = !isBaseline(scenarioDef);
  const scenarioKey = scenarioActive ? scenarioDef.key : null;

  // Only scenario rows with a full set of scores count; anything else falls back to today.
  const scenarioScores = useMemo(() => {
    if (!scenarioKey) return null;
    const slice = scenarios?.[scenarioKey];
    if (!slice || typeof slice !== "object") return null;
    const out: Record<string, StrategyScores> = {};
    for (const [id, sc] of Object.entries(slice)) if (isScores(sc)) out[id] = sc;
    return Object.keys(out).length > 0 ? out : null;
  }, [scenarios, scenarioKey]);

  const strategies = useMemo(
    () => (Array.isArray(field.strategies) ? field.strategies.filter(isStrategy) : []),
    [field.strategies],
  );
  // The region (which season windows and which market note apply) comes from the field's own metadata,
  // not from its id: a live field anywhere on Earth names its region there.
  const info = useMemo(() => fieldInfo(field), [field]);
  const region = info.region;
  const whatIfsAvailable = hasWhatIfs(scenarios);

  // Choices: sessionStorage via an external store (server render and first paint use defaults).
  const raw = useSyncExternalStore(
    subscribeChoices,
    () => readChoicesRaw(field.id),
    () => null,
  );
  const choices = useMemo(() => parseChoices(raw), [raw]);

  const ranked = useMemo(
    () => rankStrategies(strategies, toPriorities(choices), scenarioScores),
    [strategies, choices, scenarioScores],
  );

  // Why-it-moved lines belong to the scenario they were made under.
  const [moved, setMoved] = useState<{ scenario: string | null; reasons: Record<string, string> }>({
    scenario: null,
    reasons: {},
  });
  const reasons = moved.scenario === scenarioKey ? moved.reasons : {};
  /** Set by a grower's change so only that re-order slides (not the restore from storage). */
  const animateNext = useRef(false);
  // Like the reasons, the "what changed" line belongs to the scenario it was made under, so picking
  // another climate never leaves a stale sentence behind (and needs no state update of its own).
  const [said, setSaid] = useState<{ scenario: string | null; text: string } | null>(null);
  const summary = said && said.scenario === scenarioKey ? said.text : null;
  const [picked, setPicked] = useState<string[]>([]);

  const apply = useCallback(
    (next: Choices, change: Change) => {
      const before = rankStrategies(strategies, toPriorities(choices), scenarioScores);
      const after = rankStrategies(strategies, toPriorities(next), scenarioScores);
      setMoved({ scenario: scenarioKey, reasons: moveReasons(before, after, change) });
      animateNext.current = true;
      setSaid({ scenario: scenarioKey, text: changeSummary(before, after, change) });
      writeChoices(field.id, next);
    },
    [strategies, choices, scenarioScores, scenarioKey, field.id],
  );

  const onWeight = (key: PriorityKey, weight: number) => {
    const from = choices.weights[key];
    if (weight === from) return;
    apply({ ...choices, weights: { ...choices.weights, [key]: weight } }, { type: "weight", key, from, to: weight });
  };
  const onLimit = (key: LimitKey) => {
    const on = !choices.limits[key];
    apply({ ...choices, limits: { ...choices.limits, [key]: on } }, { type: "limit", key, on });
  };
  const onReset = () => apply(DEFAULT_CHOICES, { type: "reset" });

  // The climate chips write ?scenario= and keep every other param (view, crop, q). The re-rank that
  // follows slides like a chip change does.
  const router = useRouter();
  const onScenario = (key: string) => {
    animateNext.current = true;
    const next = new URLSearchParams(window.location.search);
    if (isBaseline(scenarioFromParam(key))) next.delete("scenario");
    else next.set("scenario", key);
    const query = next.toString();
    router.replace(`${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`, { scroll: false });
  };

  // Today's order under the same priorities, for the banner's "in this future" sentence.
  const todayRanked = useMemo(
    () => (scenarioScores ? rankStrategies(strategies, toPriorities(choices), null) : null),
    [strategies, choices, scenarioScores],
  );

  // FLIP re-order: offsetTop ignores transforms, so it measures layout positions only.
  const itemEls = useRef(new Map<string, HTMLLIElement>());
  const lastTops = useRef(new Map<string, number>());
  const lastOrder = useRef<string | null>(null);
  const order = ranked.map((r) => r.id).join("|");
  // Runs after every render so the stored positions stay current when card heights change.
  useLayoutEffect(() => {
    const animate = animateNext.current && lastOrder.current !== null && lastOrder.current !== order;
    animateNext.current = false;
    lastOrder.current = order;
    const reduce = prefersReducedMotion();
    const prev = lastTops.current;
    const next = new Map<string, number>();
    itemEls.current.forEach((el, id) => {
      const top = el.offsetTop;
      next.set(id, top);
      const before = prev.get(id);
      if (!animate || reduce || before === undefined || before === top) return;
      el.style.transition = "none";
      el.style.transform = `translateY(${before - top}px)`;
      void el.offsetHeight; // commit the inverted position before animating back
      el.style.transition = `transform 250ms ${EASE}`;
      el.style.transform = "";
    });
    lastTops.current = next;
  });

  const setItemRef = useCallback(
    (id: string) => (el: HTMLLIElement | null) => {
      if (el) itemEls.current.set(id, el);
      else itemEls.current.delete(id);
    },
    [],
  );

  const risk = useMemo(() => drySpellRisk(field), [field]);
  const legendKinds = useMemo(() => {
    const kinds = new Set<CropKind>();
    for (const s of strategies) for (const seg of layoutSeasons(s.sequence, region, 24, info.seasonShift).segments) kinds.add(seg.kind);
    return [...kinds];
  }, [strategies, region, info.seasonShift]);

  // The score bars a grower raised above the balanced start get a dot and a heavier label.
  const focus = useMemo(
    () => CHIPS.filter((c) => c.score && choices.weights[c.key] > BALANCED_WEIGHT).map((c) => c.score as ScoreKey),
    [choices.weights],
  );

  // "What you grow now", for the "Compared with what you grow now" block on the other cards.
  const now = useMemo(() => ranked.find((r) => r.isCurrent), [ranked]);
  const baseline = useMemo<RotationBaseline | undefined>(() => {
    if (!now) return undefined;
    const layout = layoutSeasons(now.sequence, region, 24, info.seasonShift);
    return {
      scores: now.effectiveScores,
      bareMonths: layout.unknown.length === 0 ? layout.bareMonthsPerYear : null,
      satelliteBare: satelliteBareMonths(field),
    };
  }, [now, region, field, info.seasonShift]);

  const evidenceSources = useMemo(
    () => strategies.flatMap((s) => (Array.isArray(s.evidence) ? s.evidence.map((e) => e?.source) : [])).filter(Boolean),
    [strategies],
  );

  const pickedPair = picked.length === 2 ? picked.map((id) => ranked.find((r) => r.id === id)) : [];
  const [pa, pb] = pickedPair;
  // Changes when the pair does, so "See the two side by side" also scrolls to a panel that is open.
  const pairKey = pa && pb ? `${pa.id}|${pb.id}` : "";

  // The ticked checkbox is at the bottom of a tall card and the panel opens above the list, so bring
  // the panel into view and move focus to it when the second card is picked.
  const pairRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!pairKey) return;
    pairRef.current?.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    pairRef.current?.focus({ preventScroll: true });
  }, [pairKey]);

  // No rotation could be scored (a live field where the public services had nothing for this spot):
  // say so plainly, with the reason, and show no priorities, since there is nothing for them to rank.
  if (strategies.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <header className="px-1">
          <p className="eyebrow">Compare rotations</p>
          <h1 className="mt-1 text-h1 text-loam">Rotations for your field</h1>
        </header>
        <NotEnoughData field={field} part="strategies">
          <p>
            No rotation could be scored for this spot, so there is nothing to compare. The{" "}
            <Link href={fieldHref(field.id, { view: "story" })} className="font-medium">
              Field story
            </Link>{" "}
            shows what we could read here.
          </p>
        </NotEnoughData>
      </div>
    );
  }

  const togglePick = (id: string) =>
    setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= 2 ? cur : [...cur, id]));

  /** Closing the panel drops focus on the list heading rather than on a control that has gone. */
  const closePair = () => {
    setPicked([]);
    titleRef.current?.focus();
  };

  // The line is quiet until the grower starts picking: the checkbox says what it does.
  const pickStatus =
    pa && pb
      ? `Showing ${pa.name} and ${pb.name} side by side, above the list.`
      : picked.length === 1
        ? "Pick one more to compare two."
        : "";

  const best = ranked[0];
  const bestIsNow = best.isCurrent;
  // A live field can have only one rotation that could be scored: there is nothing to rank or compare.
  const onlyOne = ranked.length === 1;

  return (
    <div className="flex flex-col gap-4">
      {/* The answer in words: who wins for this field, and what it is worth against what grows now. */}
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3 px-1">
        <div className="min-w-0 flex-1 basis-[22rem]">
          <p className="eyebrow">Compare rotations</p>
          <h1 className="mt-1 text-h1 text-loam">Rotations for your field</h1>
          <p className="mt-3 text-h4 font-medium text-loam">
            {onlyOne ? "Your rotation: " : "Best fit: "}
            <RotationName name={best.name} />
          </p>
          <p aria-live="polite" className="mt-2 text-[18px] leading-normal text-loam-2 sm:text-[20px]">
            {onlyOne ? (
              <>
                <span className="figure font-medium text-loam">{best.fit}</span> out of 100 for your priorities.
              </>
            ) : bestIsNow ? (
              "What you grow now is already your best fit."
            ) : now ? (
              <>
                <span className="figure font-medium text-loam">{best.fit}</span> out of 100, against{" "}
                <span className="figure font-medium text-loam">{now.fit}</span> for what you grow now (
                <RotationName name={now.name} />
                ).
              </>
            ) : (
              <>
                <span className="figure font-medium text-loam">{best.fit}</span> out of 100.
              </>
            )}
          </p>
        </div>
        {!onlyOne && !bestIsNow && now ? (
          <Button variant="secondary" size="sm" onClick={() => setPicked([best.id, now.id])} className="shrink-0">
            <Icon name="compare" size={16} />
            See the two side by side
          </Button>
        ) : null}
      </header>

      <PriorityPanel
        choices={choices}
        onWeight={onWeight}
        onLimit={onLimit}
        onReset={onReset}
        canReset={!isDefaultChoices(choices)}
        summary={summary}
        scenarioKey={scenarioKey}
        onScenario={onScenario}
        whatIfsAvailable={whatIfsAvailable}
      />

      {scenarioActive ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-sage bg-teal-soft px-4 py-3.5 text-loam sm:flex-nowrap sm:px-5"
        >
          <Icon name="layers" size={20} className="shrink-0 text-teal" />
          <p className="max-w-[44em] flex-1 text-[16px]">
            <span className="font-medium">
              What-if, not a forecast. {scenarioDef.showing}: {scenarioDef.detail}.
            </span>{" "}
            {scenarioScores ? (
              <>
                Scores on every card are for this future; small numbers show the change from today.{" "}
                {todayRanked ? <ScenarioVerdict today={todayRanked} future={ranked} /> : null} The tick on each bar
                marks today&rsquo;s score.
              </>
            ) : (
              "We have no what-if scores for this field yet, so these are today's scores."
            )}
          </p>
          <Link
            href={fieldHref(field.id, { view: "compare" })}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md font-medium text-teal underline decoration-sage underline-offset-4 hover:text-loam"
          >
            <Icon name="arrowLeft" size={16} />
            Back to today
          </Link>
        </div>
      ) : null}

      {pa && pb ? (
        <section
          ref={pairRef}
          tabIndex={-1}
          aria-label="Two rotations side by side"
          className="scroll-mt-36 outline-none lg:scroll-mt-20"
        >
          <CompareTwo a={pa} b={pb} fieldId={field.id} region={region} scenario={scenarioKey} onClose={closePair} />
        </section>
      ) : null}

      <section aria-labelledby="ranked-title">
        <div className="flex flex-col items-start justify-between gap-2 px-1 md:flex-row md:items-end md:gap-6">
          <h2
            id="ranked-title"
            ref={titleRef}
            tabIndex={-1}
            className="text-h3 text-loam outline-none"
          >
            {onlyOne ? `1 rotation for ${field.name}` : `${ranked.length} rotations for ${field.name}, best fit first`}
          </h2>
          <p aria-live="polite" className="max-w-[32em] shrink-0 text-small text-muted md:text-right">
            <RotationName name={pickStatus} />
          </p>
        </div>
        {/* Two columns keep the explanation, the key and the two "what does this mean" links above the
            first card without pushing its season bars off a 1280 x 720 screen. */}
        <div className="mt-2 grid grid-cols-1 items-start gap-x-10 gap-y-4 px-1 md:grid-cols-2 md:gap-y-2">
          <div className="flex min-w-0 flex-col gap-1.5">
            <p className="max-w-[34em] text-small text-loam-2">
              Scores are Exo Crop estimates that rank your options, not yield forecasts. Fit is one 0 to 100 score:
              the seven scores on each card, weighted by your priorities above.
              {onlyOne ? null : ` A gap under ${CLOSE_CALL_POINTS} points is a close call, by our rule of thumb.`}
            </p>
            {legendKinds.includes("dcsoy") ? (
              <p className="max-w-[34em] text-caption text-muted">
                Double-crop soybean: soybean planted right after wheat is cut, in the same year.
              </p>
            ) : null}
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <CropLegend kinds={legendKinds} className="min-w-0" />
            {/* The season bars on every card are typical windows: say whose calendar they follow. */}
            <p className="max-w-[34em] text-caption text-muted">
              {SEASON_BARS_NOTE} {seasonWindowsNote(region)}
            </p>
            <div className="flex flex-wrap items-start gap-x-5 gap-y-2">
              <WhatDoesThisMean
                glossary={glossary}
                glossaryKey="cover-crop"
                className="min-w-0 max-w-[34em] open:basis-full"
              />
              <FitExplainer region={region} />
            </div>
          </div>
        </div>

        {/* One scored rotation: say so, so the single card does not read as a ranking. */}
        {onlyOne ? (
          <p
            role="note"
            className="mt-3 flex items-start gap-2.5 rounded-control border border-line bg-paper px-4 py-3 text-small text-loam"
          >
            <Icon name="info" size={20} className="mt-px shrink-0 text-teal" />
            <span>
              {best.isCurrent
                ? "Only your current rotation could be scored for this spot."
                : "Only one rotation could be scored for this spot, and it is not the one you grow now."}{" "}
              There are no alternatives to rank, so there is nothing to compare yet.
            </span>
          </p>
        ) : null}

        <ul className="relative mt-3 flex list-none flex-col gap-4 p-0">
          {ranked.map((s) => (
            <RotationCard
              key={s.id}
              cardRef={setItemRef(s.id)}
              strategy={s}
              fieldId={field.id}
              region={region}
              seasonShift={info.seasonShift}
              risk={risk}
              scenario={scenarioKey}
              plantingCrop={field.planting?.crop ?? ""}
              showScenarioChange={!!scenarioScores?.[s.id]}
              focus={focus}
              baseline={baseline}
              reason={reasons[s.id]}
              picked={picked.includes(s.id)}
              pickDisabled={picked.length >= 2 && !picked.includes(s.id)}
              onPick={() => togglePick(s.id)}
              canPick={!onlyOne}
            />
          ))}
        </ul>
      </section>

      <footer className="flex flex-col gap-3 border-t border-line px-1 pt-5 text-[15px] text-loam-2">
        {region === "piedmont" ? (
          <p className="max-w-[32em]">
            Income uses USDA NASS prices received in North Carolina (5-year marketing-year average) times yield. It is
            gross revenue, not profit.
          </p>
        ) : (
          <p className="max-w-[32em]">
            {MARKET_NOTE} No local price source is on file for this region, so income here is a rough estimate. It is
            gross revenue, not profit.
          </p>
        )}
        <p className="max-w-[32em]">
          This is advice, not a plan. You and your extension agent know this field best and make the call.
        </p>
        <SourceCaption
          sources={evidenceSources}
          note="Scores are Exo Crop estimates; each rotation's “See why” page lists the evidence behind them."
        />
      </footer>
    </div>
  );
}
