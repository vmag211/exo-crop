"use client";

// "What matters most to you?": multi-select priority chips, limit switches and Reset.
// Stateless: the parent owns the choices and re-ranks on every change.
// Kept compact (about 210 px tall at 960 px wide) so the first card's season bars stay on screen at
// 1280 x 720 and the grower can watch the cards re-rank as they click.

import { Icon } from "@/components/shared/Icon";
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
};

export function PriorityPanel({ choices, onChip, onLimit, onReset, canReset, summary }: PriorityPanelProps) {
  return (
    <section aria-labelledby="priorities-title" className="rounded-card border border-line bg-paper px-5 pb-4 pt-4 shadow-card">
      <div className="flex items-center justify-between gap-6">
        <h2 id="priorities-title" className="font-display text-[24px] font-semibold leading-tight tracking-[-0.015em] text-loam">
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
      <p aria-live="polite" className="mt-2.5 min-h-[24px] text-[15px] leading-normal text-loam-2">
        {summary ? (
          <span className="inline-flex items-start gap-2">
            <Icon name="compare" size={20} className="mt-px shrink-0 text-field-green" />
            <RotationName name={summary} />
          </span>
        ) : (
          <span className="text-muted">
            {choices.chips.length === 0
              ? "Pick as many as you like and the rotations below re-rank. Nothing picked yet, so all six count the same."
              : `Each one you pick counts ${CHOSEN_WEIGHT} times as much as the rest.`}
          </span>
        )}
      </p>

      <div
        role="group"
        aria-label="What your farm has"
        className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3"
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
    </section>
  );
}
