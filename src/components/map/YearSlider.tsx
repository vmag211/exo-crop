// Year slider for layers whose values change over time: a labelled range input over the years in
// the layer file, with the chosen year as a figure. values[i] in the file matches years[i].

import { useId } from "react";

export function YearSlider({
  years,
  index,
  onChange,
  changesOverTime,
}: {
  years: readonly number[];
  index: number;
  /** Called with the new position in `years`. */
  onChange: (index: number) => void;
  /** False when every year in the file holds the same values: there is nothing to slide through. */
  changesOverTime: boolean;
}) {
  const id = useId();
  const year = years[index];

  if (!changesOverTime) {
    return (
      <div className="rounded-control border border-line bg-paper px-4 py-3.5">
        <p className="text-[15px] font-medium text-loam">Year shown</p>
        <p className="mt-1 text-[14px] leading-snug text-loam-2">
          {years.length > 1 ? (
            "This layer is the same in every year on file, so there is no year to choose."
          ) : (
            <>
              This layer has one year on file: <span className="figure">{year}</span>.
            </>
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-control border border-line bg-paper px-4 py-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[15px] font-medium text-loam">
          Year shown
        </label>
        <output htmlFor={id} className="figure text-[22px] font-medium leading-none text-loam">
          {year}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={years.length - 1}
        step={1}
        value={index}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-valuetext={String(year)}
        className="mt-3 block h-6 w-full cursor-pointer accent-field-green"
      />
      <div aria-hidden="true" className="figure mt-1 flex justify-between text-[14px] leading-none text-muted">
        <span>{years[0]}</span>
        <span>{years[years.length - 1]}</span>
      </div>
    </div>
  );
}
