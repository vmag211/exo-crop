"use client";

// "What matters most to you?": multi-select priority chips, limit switches and Reset.
// Stateless: the parent owns the choices and re-ranks on every change.

import { Icon } from "@/components/shared/Icon";
import { CHIPS, CHOSEN_WEIGHT, LIMITS, type Choices } from "@/components/compare/compareState";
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
    <section aria-labelledby="priorities-title" className="rounded-card border border-line bg-paper px-7 pb-6 pt-6 shadow-card">
      <div className="flex items-start justify-between gap-6">
        <div>
          <h2 id="priorities-title" className="font-display text-[28px] font-semibold leading-tight tracking-[-0.015em] text-loam">
            What matters most to you?
          </h2>
          <p className="mt-1 text-loam-2">
            Pick as many as you like. The rotations below re-rank as you choose.
          </p>
        </div>
        <button
          type="button"
          onClick={onReset}
          disabled={!canReset}
          className="mt-1 inline-flex shrink-0 items-center gap-1.5 rounded-md px-1 text-[15px] font-medium text-field-green underline decoration-sage underline-offset-4 transition-colors duration-150 hover:text-loam disabled:cursor-default disabled:text-muted disabled:no-underline"
        >
          <Icon name="reset" size={16} />
          Reset
        </button>
      </div>

      <div role="group" aria-label="Your priorities" className="mt-5 flex flex-wrap gap-2.5">
        {CHIPS.map((chip) => {
          const on = choices.chips.includes(chip.key);
          return (
            <button
              key={chip.key}
              type="button"
              aria-pressed={on}
              onClick={() => onChip(chip.key)}
              className={`inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[16px] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] ${
                on
                  ? "border-field-green bg-sage-soft text-loam shadow-[inset_0_0_0_1px_var(--color-field-green)]"
                  : "border-line bg-paper text-loam-2 hover:border-sage hover:bg-oat"
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex size-[18px] items-center justify-center rounded-full border transition-colors duration-150 ${
                  on ? "border-field-green bg-field-green text-paper" : "border-line bg-paper text-transparent"
                }`}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </span>
              {chip.label}
            </button>
          );
        })}
      </div>
      <p className="mt-2.5 text-[13px] text-muted">
        {choices.chips.length === 0
          ? "Nothing picked yet, so all six count the same."
          : `Each one you pick counts ${CHOSEN_WEIGHT} times as much as the rest.`}
      </p>

      <div className="mt-5 border-t border-line pt-5">
        <p className="text-[15px] font-medium text-loam">What your farm has</p>
        <ul className="mt-3 flex flex-wrap gap-x-7 gap-y-3">
          {LIMITS.map((limit) => {
            const on = choices.limits[limit.key];
            return (
              <li key={limit.key}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => onLimit(limit.key)}
                  className="group inline-flex items-center gap-3 rounded-md py-0.5 text-[16px] text-loam"
                >
                  <span
                    aria-hidden="true"
                    className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors duration-200 ${
                      on ? "border-field-green bg-field-green" : "border-muted/50 bg-line/70 group-hover:bg-line"
                    }`}
                  >
                    <span
                      className={`absolute left-0.5 size-[18px] rounded-full bg-paper shadow-[0_1px_2px_color-mix(in_srgb,var(--color-loam)_25%,transparent)] transition-transform duration-200 motion-reduce:transition-none ${
                        on ? "translate-x-4" : "translate-x-0"
                      }`}
                    />
                  </span>
                  {limit.label}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <p aria-live="polite" className="mt-5 min-h-[24px] text-[15px] text-loam-2">
        {summary ? (
          <span className="inline-flex items-start gap-2">
            <Icon name="compare" size={20} className="mt-px shrink-0 text-field-green" />
            {summary}
          </span>
        ) : null}
      </p>
    </section>
  );
}
