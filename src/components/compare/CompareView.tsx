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
  clearAllChoices,
  DEFAULT_CHOICES,
  isDefaultChoices,
  MAX_WEIGHT,
  moveReasons,
  scoreLabel,
  changeSummary,
  parseChoices,
  readChoicesOwner,
  readChoicesRaw,
  subscribeChoices,
  toPriorities,
  writeChoices,
  writeChoicesOwner,
  type Change,
  type Choices,
} from "@/components/compare/compareState";
import type { RotationBaseline } from "@/components/compare/baseline";
import { PriorityPanel } from "@/components/compare/PriorityPanel";
import { RotationCard } from "@/components/compare/RotationCard";
import { SaveSetupControl } from "@/components/compare/SaveSetupControl";
import { SavedSetupNote } from "@/components/compare/SavedSetupNote";
import { fillNodes } from "@/components/compare/richText";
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
import { hasWhatIfs, isBaseline, scenarioFromParam, scenarioText } from "@/components/shared/scenarios";
import { layoutSeasons, type Region } from "@/components/shared/seasons";
import { seasonBarsNote, seasonWindowsNote } from "@/components/shared/SeasonBars";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import type { FieldScenarios, LoadedField } from "@/lib/content";
import { useLocale, useT } from "@/lib/i18n/client";
import type { TFunction } from "@/lib/i18n/translate";
import { BASELINE_WEIGHT, LIVESTOCK_FORAGE_BONUS, PENALTY, rankStrategies, type RankedStrategy } from "@/lib/ranking";
import { getFieldConfig, useSession } from "@/lib/saved";
import type { Glossary, LimitKey, PriorityKey, ScoreKey, Strategy, StrategyScores } from "@/lib/types";

/** `scenarios`: this field's slice of data/scenarios.json (scenarioKey -> strategyId -> scores). */
export type CompareViewProps = { field: LoadedField; scenarios: FieldScenarios; glossary: Glossary };

const SCORE_KEYS: ScoreKey[] = ["water", "soil", "erosion", "nitrogen", "pests", "climateFit", "market"];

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
function scoreMeanings(region: Region, t: TFunction): { label: string; text: string }[] {
  const plain = ["water", "soil", "erosion", "nitrogen", "pests", "climateFit"] as const;
  return [
    ...plain.map((key) => ({ label: scoreLabel(t, key), text: t(`compare.meaning.${key}`) })),
    {
      label: scoreLabel(t, "market"),
      text:
        region === "piedmont"
          ? t("compare.meaning.market.piedmont")
          : t("compare.meaning.market.other", { note: t("compare.market.note") }),
    },
  ];
}

/** "How is fit worked out?": the seven scores, where the rules come from, then the weights and limits. */
function FitExplainer({ region }: { region: Region }) {
  const t = useT();
  return (
    <details className="group min-w-0 text-base open:basis-full">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-md text-small font-medium text-teal hover:underline [&::-webkit-details-marker]:hidden">
        <Icon name="info" size={16} />
        {t("compare.fit.summary")}
        <Icon name="chevronDown" size={16} className="transition-transform duration-150 group-open:rotate-180" />
      </summary>
      <div className="mt-2 flex max-w-[34em] flex-col gap-2.5 rounded-control border border-line bg-paper px-4 py-3.5 text-[15px] leading-snug text-loam shadow-card">
        <p>{t("compare.fit.intro")}</p>
        <dl className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[14px]">
          {scoreMeanings(region, t).map((row) => (
            <div key={row.label} className="contents">
              <dt className="font-medium text-loam">{row.label}</dt>
              <dd className="m-0 text-loam-2">{row.text}</dd>
            </div>
          ))}
        </dl>
        <p>{t("compare.fit.rules")}</p>
        <p>
          {t("compare.fit.weights", {
            max: MAX_WEIGHT,
            balanced: BALANCED_WEIGHT,
            baseline: BASELINE_WEIGHT === 1 ? t("compare.fit.once") : t("compare.fit.times", { count: BASELINE_WEIGHT }),
          })}
        </p>
        <p>{t("compare.fit.forage")}</p>
        <p>
          {t("compare.fit.limits", {
            irrigation: PENALTY.irrigation,
            specialty: PENALTY.specialtyMarket,
            grazing: PENALTY.livestockGrazing,
            hay: PENALTY.livestockHay,
            noTill: PENALTY.noTill,
            bonus: LIVESTOCK_FORAGE_BONUS,
          })}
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
  const t = useT();
  const todayTop = today[0];
  const top = future[0];
  if (!todayTop || !top) return null;
  if (todayTop.id !== top.id) {
    return (
      <>
        {fillNodes(t("compare.verdict.better"), {
          best: <RotationName name={top.name} />,
          today: <RotationName name={todayTop.name} />,
        })}
      </>
    );
  }
  const was = today.find((r) => r.isCurrent)?.fit;
  const now = future.find((r) => r.isCurrent)?.fit;
  if (was === undefined || now === undefined) {
    return <>{fillNodes(t("compare.verdict.bestStaysOnly"), { best: <RotationName name={top.name} /> })}</>;
  }
  const change =
    now < was
      ? t("compare.verdict.falls", { was, now })
      : now > was
        ? t("compare.verdict.rises", { was, now })
        : t("compare.verdict.stays", { now });
  if (top.isCurrent) return <>{t("compare.verdict.currentBest", { change })}</>;
  return <>{fillNodes(t("compare.verdict.bestStays", { change }), { best: <RotationName name={top.name} /> })}</>;
}

const EASE = "cubic-bezier(0.2, 0, 0, 1)";

/** `${userId}:${fieldId}` of every field whose saved setup was already looked up on this page visit. */
const restoreTried = new Set<string>();

/**
 * True when this visit holds no choices for the field yet. Only apply() writes the store, so a stored
 * balanced start means the grower reset on purpose: that must not be overwritten by the saved setup on
 * the next load.
 */
function choicesUntouched(fieldId: string): boolean {
  return readChoicesRaw(fieldId) === null;
}

/**
 * The current address with ?scenario= set to `key` (removed for today, or for null), keeping every other
 * param (view, crop, q) and the hash. Only call from an event handler or an effect.
 */
function withScenario(key: string | null): string {
  const next = new URLSearchParams(window.location.search);
  if (key === null || isBaseline(scenarioFromParam(key))) next.delete("scenario");
  else next.set("scenario", key);
  const query = next.toString();
  return `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
}

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function CompareView({ field, scenarios, glossary }: CompareViewProps) {
  const t = useT();
  const locale = useLocale();
  const params = useSearchParams();
  // The signed-in grower's id (null when signed out, still checking, or saving is not set up).
  const session = useSession();
  const userId = session.ready && session.configured ? (session.user?.id ?? null) : null;
  const scenarioDef = scenarioFromParam(params.get("scenario"));
  const scenarioActive = !isBaseline(scenarioDef);
  const scenarioKey = scenarioActive ? scenarioDef.key : null;
  const scenarioWords = scenarioText(scenarioFromParam(params.get("scenario")), locale);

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
  const info = useMemo(() => fieldInfo(field, locale), [field, locale]);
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
  // Set when a signed-in grower's saved setup was loaded for this field; the note says so until they change anything.
  const [restored, setRestored] = useState<{ fieldId: string; scenarioSet: boolean } | null>(null);

  const apply = useCallback(
    (next: Choices, change: Change) => {
      const before = rankStrategies(strategies, toPriorities(choices), scenarioScores);
      const after = rankStrategies(strategies, toPriorities(next), scenarioScores);
      setMoved({ scenario: scenarioKey, reasons: moveReasons(before, after, change, locale) });
      animateNext.current = true;
      setSaid({ scenario: scenarioKey, text: changeSummary(before, after, change, locale) });
      setRestored(null);
      writeChoices(field.id, next);
    },
    [strategies, choices, scenarioScores, scenarioKey, field.id, locale],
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
    setRestored(null);
    router.replace(withScenario(key), { scroll: false });
  };

  // A signed-in grower who opens a field they have not touched this visit gets their saved setup back:
  // the weights and limits through the store, and the climate through ?scenario= unless the link names one.
  // Once per field per page visit, never during render, and silent when there is nothing saved or the
  // request fails (the page works the same without it). A setup the grower starts changing first wins.
  useEffect(() => {
    if (!userId) return;
    // Another account on this browser never starts from the previous one's sliders: forget them first.
    const owner = readChoicesOwner();
    if (owner !== null && owner !== userId) clearAllChoices();
    writeChoicesOwner(userId);
    if (strategies.length === 0) return;
    const key = `${userId}:${field.id}`;
    if (restoreTried.has(key)) return;
    restoreTried.add(key);
    if (!choicesUntouched(field.id)) return;

    let cancelled = false;
    let settled = false;
    getFieldConfig(field.id)
      .then((result) => {
        if (cancelled) return;
        settled = true;
        if (!result.ok) {
          // The lookup failed (offline, signed out): let the next visit to this field ask again.
          restoreTried.delete(key);
          return;
        }
        if (!result.data?.compare) return;
        if (!choicesUntouched(field.id)) return; // the grower moved a slider while this loaded
        const saved = result.data.compare;

        // Whatever came back goes through the same validation as anything read from storage.
        const savedChoices = parseChoices(JSON.stringify({ weights: saved.weights, limits: saved.limits }));
        let applied = false;
        if (!isDefaultChoices(savedChoices)) {
          writeChoices(field.id, savedChoices); // no slide: animateNext stays off
          applied = true;
        }

        // A climate in the link wins over the saved one.
        let scenarioSet = false;
        const def = scenarioFromParam(typeof saved.scenario === "string" ? saved.scenario : null);
        if (whatIfsAvailable && !isBaseline(def) && !new URLSearchParams(window.location.search).has("scenario")) {
          router.replace(withScenario(def.key), { scroll: false });
          scenarioSet = true;
          applied = true;
        }
        if (applied) setRestored({ fieldId: field.id, scenarioSet });
      })
      .catch(() => {
        if (cancelled) return;
        settled = true;
        restoreTried.delete(key);
      });
    return () => {
      cancelled = true;
      // Cleaned up before the answer came (React's development double run, or leaving the view): let the next run ask again.
      if (!settled) restoreTried.delete(key);
    };
  }, [userId, field.id, strategies.length, whatIfsAvailable, router]);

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

  const risk = useMemo(() => drySpellRisk(field, locale), [field, locale]);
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
          <p className="eyebrow">{t("compare.header.eyebrow")}</p>
          <h1 className="mt-1 text-h1 text-loam">{t("compare.header.title")}</h1>
        </header>
        <NotEnoughData field={field} part="strategies">
          <p>
            {fillNodes(t("compare.empty.body"), {
              link: (
                <Link href={fieldHref(field.id, { view: "story" })} className="font-medium">
                  {t("compare.empty.story")}
                </Link>
              ),
            })}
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

  /** Hides the note and parks focus on the list heading, so the button that was pressed does not leave focus on nothing. */
  const hideRestoredNote = () => {
    setRestored(null);
    titleRef.current?.focus({ preventScroll: true });
  };
  const onBackToDefaults = () => {
    onReset();
    if (restored?.scenarioSet) router.replace(withScenario(null), { scroll: false });
    hideRestoredNote();
  };

  // The line is quiet until the grower starts picking: the checkbox says what it does.
  const pickStatus =
    pa && pb
      ? t("compare.pick.two", { a: pa.name, b: pb.name })
      : picked.length === 1
        ? t("compare.pick.one")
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
          <p className="eyebrow">{t("compare.header.eyebrow")}</p>
          <h1 className="mt-1 text-h1 text-loam">{t("compare.header.title")}</h1>
          <p className="mt-3 text-h4 font-medium text-loam">
            {onlyOne ? t("compare.header.yourRotation") : t("compare.header.bestFit")}
            <RotationName name={best.name} />
          </p>
          <p aria-live="polite" className="mt-2 text-[18px] leading-normal text-loam-2 sm:text-[20px]">
            {onlyOne ? (
              <>
                {fillNodes(t("compare.header.onlyOne"), {
                  fit: <span className="figure font-medium text-loam">{best.fit}</span>,
                })}
              </>
            ) : bestIsNow ? (
              t("compare.header.bestIsNow")
            ) : now ? (
              <>
                {fillNodes(t("compare.header.against"), {
                  fit: <span className="figure font-medium text-loam">{best.fit}</span>,
                  now: <span className="figure font-medium text-loam">{now.fit}</span>,
                  name: <RotationName name={now.name} />,
                })}
              </>
            ) : (
              <>
                {fillNodes(t("compare.header.fitOnly"), {
                  fit: <span className="figure font-medium text-loam">{best.fit}</span>,
                })}
              </>
            )}
          </p>
        </div>
        {!onlyOne && !bestIsNow && now ? (
          <Button variant="secondary" size="sm" onClick={() => setPicked([best.id, now.id])} className="shrink-0">
            <Icon name="compare" size={16} />
            {t("compare.header.sideBySide")}
          </Button>
        ) : null}
      </header>

      {/* Always mounted, so a screen reader hears the restore when it happens; the note below is for the eyes. */}
      <div role="status" className="sr-only">
        {restored?.fieldId === field.id
          ? `${t("saved.compare.restored")}. ${t(restored.scenarioSet ? "saved.compare.restoredBody" : "saved.compare.restoredBodyNoClimate")}`
          : ""}
      </div>
      {restored?.fieldId === field.id ? (
        <SavedSetupNote
          scenarioSet={restored.scenarioSet}
          onBackToDefaults={onBackToDefaults}
          onDismiss={hideRestoredNote}
        />
      ) : null}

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
        saveSlot={<SaveSetupControl fieldId={field.id} choices={choices} scenarioKey={scenarioKey} />}
      />

      {scenarioActive ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-sage bg-teal-soft px-4 py-3.5 text-loam sm:flex-nowrap sm:px-5"
        >
          <Icon name="layers" size={20} className="shrink-0 text-teal" />
          <p className="max-w-[44em] flex-1 text-[16px]">
            <span className="font-medium">
              {t("compare.banner.whatIf", { showing: scenarioWords.showing ?? "", detail: scenarioWords.detail ?? "" })}
            </span>{" "}
            {scenarioScores ? (
              <>
                {t("compare.banner.scores")}{" "}
                {todayRanked ? <ScenarioVerdict today={todayRanked} future={ranked} /> : null} {t("compare.banner.tick")}
              </>
            ) : (
              t("compare.banner.noScores")
            )}
          </p>
          <Link
            href={fieldHref(field.id, { view: "compare" })}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md font-medium text-teal underline decoration-sage underline-offset-4 hover:text-loam"
          >
            <Icon name="arrowLeft" size={16} />
            {t("compare.banner.back")}
          </Link>
        </div>
      ) : null}

      {pa && pb ? (
        <section
          ref={pairRef}
          tabIndex={-1}
          aria-label={t("compare.pair.label")}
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
            {onlyOne ? t("compare.ranked.one", { name: field.name }) : t("compare.ranked.other", { count: ranked.length, name: field.name })}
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
              {t("compare.explain.scores")}
              {onlyOne ? null : ` ${t("compare.explain.closeCall", { points: CLOSE_CALL_POINTS })}`}
            </p>
            {legendKinds.includes("dcsoy") ? (
              <p className="max-w-[34em] text-caption text-muted">
                {t("compare.explain.dcsoy")}
              </p>
            ) : null}
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <CropLegend kinds={legendKinds} className="min-w-0" />
            {/* The season bars on every card are typical windows: say whose calendar they follow. */}
            <p className="max-w-[34em] text-caption text-muted">
              {seasonBarsNote(locale)} {seasonWindowsNote(region, locale)}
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
              {best.isCurrent ? t("compare.only.current") : t("compare.only.other")}{" "}
              {t("compare.only.rest")}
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
          <p className="max-w-[32em]">{t("compare.footer.piedmont")}</p>
        ) : (
          <p className="max-w-[32em]">{t("compare.footer.elsewhere", { note: t("compare.market.note") })}</p>
        )}
        <p className="max-w-[32em]">{t("compare.footer.advice")}</p>
        <SourceCaption
          sources={evidenceSources}
          note={t("compare.footer.sourceNote")}
        />
      </footer>
    </div>
  );
}
