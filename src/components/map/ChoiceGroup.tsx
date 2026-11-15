// A radio group drawn as tiles, in the style of the map layer switcher: native radio inputs (so the
// arrow keys move between choices and screen readers hear a radio group), a ring mark, a teal border
// and a soft teal fill on the chosen tile. Used by the local satellite map for its picture, distance
// and date choices. Selected is shown by the mark and the border, never by colour alone.

import { useId, type ReactNode } from "react";

export type Choice<T extends string> = {
  value: T;
  label: ReactNode;
  /** A short second line: what the choice shows, or how far it looks. */
  hint?: ReactNode;
  /** Words for a screen reader when the label and hint read badly together. */
  ariaLabel?: string;
};

/**
 * The ring that marks the chosen tile. Drawn with borders, not fills, so it survives forced-colours
 * mode. `selected` only switches the inner dot; the tile decides the surrounding colours.
 */
export function RadioMark({ selected }: { selected: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`grid size-[18px] shrink-0 place-items-center rounded-full border-[1.5px] bg-paper transition-[border-color] duration-150 ${
        selected ? "border-teal" : "border-muted"
      }`}
    >
      <span
        className={`rounded-full border-[4.5px] border-teal transition-[scale,opacity] duration-150 ease-out motion-reduce:transition-none ${
          selected ? "scale-100 opacity-100" : "scale-50 opacity-0"
        }`}
      />
    </span>
  );
}

export const TILE_BASE =
  "flex cursor-pointer rounded-control border px-3 py-2.5 transition-[background-color,border-color] duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-teal";
export const TILE_SELECTED = "border-teal bg-teal-soft";
// The idle edge is the muted ink at 80 %: 3.6:1 on the white tile and 3.1:1 on the cream page, so it
// meets the 3:1 non-text minimum (the old `border-line` hairline was only about 1.5:1).
export const TILE_IDLE = "border-muted/80 bg-paper hover:border-teal hover:bg-teal-soft/50";

export function ChoiceGroup<T extends string>({
  value,
  onChange,
  choices,
  labelledBy,
  columns = 1,
}: {
  value: T;
  onChange: (value: T) => void;
  choices: readonly Choice<T>[];
  /** id of the visible heading that names the group. */
  labelledBy: string;
  /** 1 stacks the tiles (mark beside the words); 2 or more makes a grid (mark above the words). */
  columns?: 1 | 2 | 3;
}) {
  const name = useId();
  const stacked = columns === 1;
  const gridClass = columns === 1 ? "grid-cols-1" : columns === 2 ? "grid-cols-2" : "grid-cols-3";

  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className={`grid gap-2 ${gridClass}`}>
      {choices.map((choice) => {
        const selected = choice.value === value;
        return (
          <label
            key={choice.value}
            className={`${TILE_BASE} ${selected ? TILE_SELECTED : TILE_IDLE} ${stacked ? "items-start gap-3" : "flex-col gap-1.5"}`}
          >
            <input
              type="radio"
              name={name}
              value={choice.value}
              checked={selected}
              onChange={() => onChange(choice.value)}
              aria-label={choice.ariaLabel}
              className="sr-only"
            />
            <span className={`flex items-center ${stacked ? "mt-0.5" : ""}`}>
              <RadioMark selected={selected} />
            </span>
            <span className="min-w-0">
              <span className={`block text-body leading-tight text-loam ${selected ? "font-semibold" : "font-medium"}`}>{choice.label}</span>
              {choice.hint ? <span className="mt-0.5 block text-caption leading-snug text-loam-2">{choice.hint}</span> : null}
            </span>
          </label>
        );
      })}
    </div>
  );
}
