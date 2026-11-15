"use client";

// "What matters most to you?": multi-select priority chips, limit switches, the climate what-if
// and Reset. Stateless apart from the instant highlight of a climate choice: the parent owns the
// choices and re-ranks on every change.
// Kept compact so the first card's season bars stay on screen at 1280 x 720 and the grower can
// watch the cards re-rank as they click: the climate row is a one-line label with its hint, then
// one line of chips.

import { useId, useOptimistic, useTransition } from "react";

import { Icon } from "@/components/shared/Icon";
import { BASELINE_SCENARIO } from "@/components/shared/nav";
import { SCENARIOS } from "@/components/shared/scenarios";
import { CHIPS, CHOSEN_WEIGHT, LIMITS, type Choices } from "@/components/compare/compareState";
import { RotationName } from "@/components/compare/RotationName";
import type { LimitKey, PriorityKey } from "@/lib/types";

export type PriorityPanelProps = {
  choices: Choices;
  onChip: (key: PriorityKey) => void;
  onLimit: (key: LimitKey) => void;
  onReset: () => void;
  canReset: boolean;
  /** Last "what changed" sentence, read out politely. */
  summary: string | null;
  /** The active what-if's key (null for today). */
  scenarioKey?: string | null;
  /** Called with a scenario key when the grower picks a climate; the row is left out without it. */
  onScenario?: (key: string) => void;
};

const NBSP = " ";

/** Keeps a figure and its unit on one line ("+2 °F", "-10 %"). Only the kind of space changes. */
const keepUnits = (text: string) => text.replace(/ (?=[°%])/g, NBSP);

const CLIMATE_HINT =
  "Same rotations, different climate: pick a future and watch the ranking. These are what-ifs, not forecasts.";

export function PriorityPanel({
  choices,
  onChip,
  onLimit,
  onReset,
  canReset,
  summary,
  scenarioKey = null,
  onScenario,
}: PriorityPanelProps) {
  const uid = useId();
  const climateLabelId = `${uid}-climate`;
  const climateHintId = `${uid}-climate-hint`;

  // Shows the chosen climate at once while the URL catches up, then follows `scenarioKey` again.
  const [shownKey, showKey] = useOptimistic(scenarioKey ?? BASELINE_SCENARIO);
  const [, startTransition] = useTransition();
  const chooseClimate = (key: string) => {
    if (!onScenario || key === shownKey) return;
    startTransition(() => {
      showKey(key);
      onScenario(key);
    });
  };

  return (
    <section aria-labelledby="priorities-title" className="rounded-card border border-line bg-paper px-5 pb-3.5 pt-3.5 shadow-card">
      <div className="flex items-center justify-between gap-6">
        <h2 id="priorities-title" className="font-display text-[20px] font-semibold leading-tight tracking-[-0.01em] text-loam">
          What matters most to you?
        </h2>
        <button
          type="button"
          onClick={onReset}
          disabled={!canReset}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-1 text-[15px] font-medium text-field-green underline decoration-sage underline-offset-4 transition-colors duration-150 hover:text-loam disabled:cursor-default disabled:text-muted disabled:no-underline"
        >
          <Icon name="reset" size={16} />
          Reset
        </button>
      </div>

      <div role="group" aria-label="Your priorities" className="mt-3 flex flex-wrap gap-2">
        {CHIPS.map((chip) => {
          const on = choices.chips.includes(chip.key);
          return (
            <button
              key={chip.key}
              type="button"
              aria-pressed={on}
              onClick={() => onChip(chip.key)}
              className={`inline-flex h-10 items-center gap-2 rounded-full border px-3.5 text-[15px] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] ${
                on
                  ? "border-field-green bg-sage-soft text-loam shadow-[inset_0_0_0_1px_var(--color-field-green)]"
                  : "border-line bg-paper text-loam-2 hover:border-sage hover:bg-oat"
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex size-4 items-center justify-center rounded-full border transition-colors duration-150 ${
                  on ? "border-field-green bg-field-green text-paper" : "border-line bg-paper text-transparent"
                }`}
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </span>
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* One always-present polite line: what just changed, or (before any change) how the chips work. */}
      <p aria-live="polite" className="mt-2 text-[15px] leading-normal text-loam-2">
        {summary ? (
          <span className="inline-flex items-start gap-2">
            <Icon name="compare" size={20} className="mt-px shrink-0 text-field-green" />
            <RotationName name={summary} />
          </span>
        ) : (
          <span className="text-muted">
            {choices.chips.length === 0
              ? "Pick as many as you like and the rotations below re-rank. Nothing picked yet, so every priority counts the same."
              : `Each one you pick counts ${CHOSEN_WEIGHT} times as much as the rest.`}
          </span>
        )}
      </p>

      <div
        role="group"
        aria-label="What your farm has"
        className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-2.5"
      >
        <span aria-hidden="true" className="text-[14px] font-medium text-loam-2">
          Your farm
        </span>
        {LIMITS.map((limit) => {
          const on = choices.limits[limit.key];
          return (
            <button
              key={limit.key}
              type="button"
              role="switch"
              aria-checked={on}
              onClick={() => onLimit(limit.key)}
              className="group inline-flex items-center gap-2 rounded-md py-1 text-[15px] text-loam"
            >
              <span
                aria-hidden="true"
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-200 ${
                  on ? "border-field-green bg-field-green" : "border-muted/50 bg-line/70 group-hover:bg-line"
                }`}
              >
                <span
                  className={`absolute left-0.5 size-3.5 rounded-full bg-paper shadow-[0_1px_2px_color-mix(in_srgb,var(--color-loam)_25%,transparent)] transition-transform duration-200 motion-reduce:transition-none ${
                    on ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </span>
              {limit.label}
            </button>
          );
        })}
      </div>

      {/* Climate: the five named what-ifs as one radio group, so the arrow keys move between them. */}
      {onScenario ? (
        <div className="mt-2 border-t border-line pt-2.5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <span id={climateLabelId} className="text-[14px] font-medium text-loam-2">
              Climate
            </span>
            <span id={climateHintId} className="text-[13px] leading-snug text-muted">
              {CLIMATE_HINT}
            </span>
          </div>
          <div
            role="radiogroup"
            aria-labelledby={climateLabelId}
            aria-describedby={climateHintId}
            className="mt-2 flex flex-wrap gap-2"
          >
            {SCENARIOS.map((scenario) => {
              const on = scenario.key === shownKey;
              return (
                <label
                  key={scenario.key}
                  className={`inline-flex h-9 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border px-3 text-[14px] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-field-green ${
                    on
                      ? "border-field-green bg-sage-soft text-loam shadow-[inset_0_0_0_1px_var(--color-field-green)]"
                      : "border-line bg-paper text-loam-2 hover:border-sage hover:bg-oat"
                  }`}
                >
                  <input
                    type="radio"
                    name={`${uid}-climate`}
                    value={scenario.key}
                    checked={on}
                    onChange={() => chooseClimate(scenario.key)}
                    className="sr-only"
                  />
                  {/* A hollow ring when off, a filled ring with a check when on: never colour alone. */}
                  <span
                    aria-hidden="true"
                    className={`flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors duration-150 ${
                      on ? "border-field-green bg-field-green text-paper" : "border-line bg-paper text-transparent"
                    }`}
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  </span>
                  {keepUnits(scenario.name)}
                </label>
              );
            })}
          </div>
        </div>
      ) : null}
    </section>
  );
}
