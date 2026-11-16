"use client";

// "What matters most to you?": six crisp 0 to 5 sliders (a line track filled in teal up to a white thumb
// with a teal ring), the limit switches and the climate what-if as chips, and Reset. Stateless apart
// from the instant highlight of a climate choice: the parent owns the choices and re-ranks on every
// change. The sliders are native range inputs, so the arrow keys, Home and End, and a screen reader's
// "3 out of 5, balanced" all work without extra code.
//
// Folded away by default (a native <details>) so the first ranked rotation sits under the page title on a
// 1280 x 720 screen. The one-row summary says what is set (sliders off balance, farm switches, climate), so
// a closed panel still tells the truth; open, it is three sliders a row, then limits and climate side by
// side, and the grower can watch the cards re-rank as they slide.

import { useId, useOptimistic, useTransition, type CSSProperties, type ReactNode } from "react";

import {
  BALANCED_WEIGHT,
  CHIPS,
  LIMITS,
  MAX_WEIGHT,
  chipLabel,
  limitLabel,
  limitShort,
  weightWord,
  type ChipDef,
  type Choices,
} from "@/components/compare/compareState";
import { Icon } from "@/components/shared/Icon";
import { BASELINE_SCENARIO } from "@/components/shared/nav";
import { RotationName } from "@/components/shared/RotationName";
import { SCENARIOS, noWhatIfsNote, scenarioText } from "@/components/shared/scenarios";
import { useLocale, useT } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/locales";
import type { TFunction } from "@/lib/i18n/translate";
import type { LimitKey, PriorityKey } from "@/lib/types";

export type PriorityPanelProps = {
  choices: Choices;
  /** The grower slid one priority to a new weight (0 to 5). */
  onWeight: (key: PriorityKey, weight: number) => void;
  onLimit: (key: LimitKey) => void;
  onReset: () => void;
  canReset: boolean;
  /** Last "what changed" sentence, read out politely. */
  summary: string | null;
  /** The active what-if's key (null for today). */
  scenarioKey?: string | null;
  /** Called with a scenario key when the grower picks a climate; the row is left out without it. */
  onScenario?: (key: string) => void;
  /** False when this field has no what-if scores (a live field): the climate chips are switched off and say why. */
  whatIfsAvailable?: boolean;
  /** Extra control shown right beside Reset (the signed-in "Save this setup" button). Nothing changes without it. */
  saveSlot?: ReactNode;
};

const NBSP = " ";

/** Keeps a figure and its unit on one line ("+2 °F", "-10 %"). Only the kind of space changes. */
const keepUnits = (text: string) => text.replace(/ (?=[°%])/g, NBSP);

/**
 * What is set, in a few words: "Balanced on all six" or the sliders that are off 3 by name and value,
 * then the farm switches that are on, then the climate. Built from the current choices only.
 */
function prioritySummary(choices: Choices, climateName: string | null, t: TFunction): string {
  const moved = CHIPS.filter((chip) => choices.weights[chip.key] !== BALANCED_WEIGHT);
  const sliders =
    moved.length === 0
      ? t("compare.panel.balanced")
      : moved.map((chip) => `${chipLabel(t, chip.key)} ${choices.weights[chip.key]}`).join(", ");
  const farm = LIMITS.filter((limit) => choices.limits[limit.key]).map((limit) => limitShort(t, limit.key));
  return [sliders, farm.length > 0 ? farm.join(", ") : t("compare.panel.noFarm"), climateName]
    .filter((part): part is string => !!part)
    .join(" · ");
}

// The range input, drawn by hand so it is the same in every browser. The track is the line colour
// with teal up to the thumb (--fill is set inline: the thumb's centre, which runs from 10 px in to
// 10 px short of the end); the thumb is white with a 2 px teal ring. Whole class names, so Tailwind
// finds them.
const RANGE =
  "m-0 block h-6 w-full cursor-pointer appearance-none bg-transparent " +
  "[&::-webkit-slider-runnable-track]:h-1.5 [&::-webkit-slider-runnable-track]:rounded-full " +
  "[&::-webkit-slider-runnable-track]:bg-[linear-gradient(to_right,var(--color-teal)_var(--fill),var(--color-line)_var(--fill))] " +
  "[&::-webkit-slider-thumb]:-mt-[7px] [&::-webkit-slider-thumb]:box-border [&::-webkit-slider-thumb]:size-5 " +
  "[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 " +
  "[&::-webkit-slider-thumb]:border-solid [&::-webkit-slider-thumb]:border-teal [&::-webkit-slider-thumb]:bg-paper " +
  "[&::-webkit-slider-thumb]:shadow-[0_1px_3px_rgb(18_38_42/0.28)] " +
  "[&::-moz-range-track]:h-1.5 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-line " +
  "[&::-moz-range-progress]:h-1.5 [&::-moz-range-progress]:rounded-full [&::-moz-range-progress]:bg-teal " +
  "[&::-moz-range-thumb]:box-border [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:rounded-full " +
  "[&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-solid [&::-moz-range-thumb]:border-teal " +
  "[&::-moz-range-thumb]:bg-paper [&::-moz-range-thumb]:shadow-[0_1px_3px_rgb(18_38_42/0.28)]";

const CHIP =
  "inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full border px-3.5 text-small font-medium pointer-coarse:h-11 " +
  "transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97]";
const CHIP_ON = "border-transparent bg-teal text-paper";
const CHIP_OFF = "border-muted/60 bg-paper text-loam-2 hover:border-teal hover:bg-teal-soft";
const CHIP_DISABLED = "cursor-not-allowed border-line bg-paper text-muted opacity-60 active:scale-100";

/** A check when on, a hollow ring when off: never colour alone, and the chip never changes width. */
function Mark({ on }: { on: boolean }) {
  return on ? (
    <Icon name="check" size={16} />
  ) : (
    <span aria-hidden="true" className="size-4 shrink-0 rounded-full border border-current opacity-40" />
  );
}

function PrioritySlider({ chip, value, onChange }: { chip: ChipDef; value: number; onChange: (weight: number) => void }) {
  const t = useT();
  const id = useId();
  const word = weightWord(t, value);
  const fill = `calc(10px + (100% - 20px) * ${value / MAX_WEIGHT})`;
  const raised = value > BALANCED_WEIGHT;
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className={`text-small ${raised ? "font-semibold" : "font-medium"} text-loam`}>
          {chipLabel(t, chip.key)}
        </label>
        <span aria-hidden="true" className="flex items-baseline gap-2 text-caption text-loam-2">
          {word}
          <span className="figure text-[13px]">
            <span className="font-medium text-loam">{value}</span>
            <span className="text-muted"> / {MAX_WEIGHT}</span>
          </span>
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={MAX_WEIGHT}
        step={1}
        value={value}
        aria-valuetext={t("compare.panel.valuetext", { value, max: MAX_WEIGHT, word: word.toLowerCase() })}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        className={RANGE}
        style={{ "--fill": fill } as CSSProperties}
      />
    </div>
  );
}

export function PriorityPanel({
  choices,
  onWeight,
  onLimit,
  onReset,
  canReset,
  summary,
  scenarioKey = null,
  onScenario,
  whatIfsAvailable = true,
  saveSlot,
}: PriorityPanelProps) {
  const t = useT();
  const locale: Locale = useLocale();
  const uid = useId();
  const limitsLabelId = `${uid}-limits`;
  const climateLabelId = `${uid}-climate`;
  const climateHintId = `${uid}-climate-hint`;

  // Shows the chosen climate at once while the URL catches up, then follows `scenarioKey` again.
  const [shownKey, showKey] = useOptimistic(scenarioKey ?? BASELINE_SCENARIO);
  const [, startTransition] = useTransition();
  const chooseClimate = (key: string) => {
    if (!onScenario || !whatIfsAvailable || key === shownKey) return;
    startTransition(() => {
      showKey(key);
      onScenario(key);
    });
  };

  const shownDef = SCENARIOS.find((c) => c.key === shownKey);
  const climateName = onScenario && shownDef ? scenarioText(shownDef, locale).name : null;

  const resetButton = (
    <button
      type="button"
      onClick={onReset}
      disabled={!canReset}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-1 text-small font-medium text-teal underline decoration-sage pointer-coarse:min-h-11 underline-offset-4 transition-colors duration-150 hover:text-loam disabled:cursor-default disabled:text-muted disabled:no-underline"
    >
      <Icon name="reset" size={16} />
      {t("compare.panel.reset")}
    </button>
  );

  return (
    <section aria-labelledby="priorities-title" className="rounded-card border border-line bg-paper shadow-card">
      {/* Closed by default: the sliders and chips are one click away, and the summary says what is set. */}
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-x-5 gap-y-1 rounded-card px-4 py-3.5 transition-colors sm:px-6 duration-150 hover:bg-cream/60 group-open:rounded-b-none motion-reduce:transition-none [&::-webkit-details-marker]:hidden">
          <h2 id="priorities-title" className="shrink-0 text-h4 text-loam">
            {t("compare.panel.title")}
          </h2>
          <span className="min-w-0 flex-1 text-small text-loam-2">{keepUnits(prioritySummary(choices, climateName, t))}</span>
          <span className="inline-flex shrink-0 items-center gap-1.5 text-small font-medium text-teal">
            <span className="group-open:hidden">{t("compare.panel.adjust")}</span>
            <span className="hidden group-open:inline">{t("compare.panel.close")}</span>
            <Icon name="chevronDown" size={16} className="transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none" />
          </span>
        </summary>

        <div className="border-t border-line px-4 pb-5 pt-4 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:gap-6">
            <p className="max-w-[40em] text-small text-loam-2">
              {t("compare.panel.intro", { max: MAX_WEIGHT, balanced: BALANCED_WEIGHT })}
            </p>
            {saveSlot ? <div className="flex shrink-0 items-center gap-4">{resetButton}{saveSlot}</div> : resetButton}
          </div>

          <div role="group" aria-label={t("compare.panel.title")} className="mt-4 grid grid-cols-1 gap-x-9 gap-y-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {CHIPS.map((chip) => (
              <PrioritySlider
                key={chip.key}
                chip={chip}
                value={choices.weights[chip.key]}
                onChange={(weight) => onWeight(chip.key, weight)}
              />
            ))}
          </div>

          {/* One always-present polite line: what just changed, or (before any change) how the sliders work. */}
          <p aria-live="polite" className="mt-3 min-h-6 text-small text-loam-2">
            {summary ? (
              <span className="inline-flex items-start gap-2">
                <Icon name="compare" size={20} className="mt-px shrink-0 text-teal" />
                <RotationName name={summary} />
              </span>
            ) : (
              <span className="text-muted">{t("compare.panel.placeholder")}</span>
            )}
          </p>

          <div className={`mt-3 grid gap-x-10 gap-y-4 border-t border-line pt-4 ${onScenario ? "grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]" : ""}`}>
            <div role="group" aria-labelledby={limitsLabelId} className="min-w-0">
              <p id={limitsLabelId} className="eyebrow">
                {t("compare.panel.farm")}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {LIMITS.map((limit) => {
                  const on = choices.limits[limit.key];
                  return (
                    <button
                      key={limit.key}
                      type="button"
                      role="switch"
                      aria-checked={on}
                      onClick={() => onLimit(limit.key)}
                      className={`${CHIP} ${on ? CHIP_ON : CHIP_OFF}`}
                    >
                      <Mark on={on} />
                      {limitLabel(t, limit.key)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Climate: the five named what-ifs as one radio group, so the arrow keys move between them. */}
            {onScenario ? (
              <div className="min-w-0">
                <p id={climateLabelId} className="eyebrow">
                  {t("compare.panel.climate")}
                </p>
                <div
                  role="radiogroup"
                  aria-labelledby={climateLabelId}
                  aria-describedby={climateHintId}
                  aria-disabled={!whatIfsAvailable || undefined}
                  className="mt-2 flex flex-wrap gap-2"
                >
                  {SCENARIOS.map((scenario) => {
                    const on = scenario.key === shownKey;
                    return (
                      <label
                        key={scenario.key}
                        className={`${CHIP} has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-teal ${
                          whatIfsAvailable ? `cursor-pointer ${on ? CHIP_ON : CHIP_OFF}` : CHIP_DISABLED
                        }`}
                      >
                        <input
                          type="radio"
                          name={`${uid}-climate`}
                          value={scenario.key}
                          checked={on}
                          disabled={!whatIfsAvailable}
                          onChange={() => chooseClimate(scenario.key)}
                          className="sr-only"
                        />
                        <Mark on={on} />
                        {keepUnits(scenarioText(scenario, locale).name)}
                      </label>
                    );
                  })}
                </div>
                <p id={climateHintId} className="mt-2 text-caption text-muted">
                  {whatIfsAvailable ? t("compare.panel.climateHint") : noWhatIfsNote(locale)}
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </details>
    </section>
  );
}
