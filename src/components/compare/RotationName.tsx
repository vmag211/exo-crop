// A rotation's name as it is printed on screen. "double-crop" is kept in one piece, so a heading
// never breaks as "Wheat / double-" over "crop soybean". Server-safe (no hooks).
//
// Stand-in for the shared RotationName (shared fix "Add a RotationName component so double-crop
// never breaks across lines"): it has the same `name` prop, so swapping the import is the only
// change once that lands. It also suits any sentence that quotes a name.

import type { ReactNode } from "react";

// The capture group makes String.split keep each match, so the matches land at the odd indexes.
const NO_BREAK = /(double-crop)/gi;

export function RotationName({ name }: { name: string }): ReactNode {
  const parts = name.split(NO_BREAK);
  if (parts.length === 1) return name;
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="whitespace-nowrap">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}
