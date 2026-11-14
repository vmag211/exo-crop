// A rotation name as text that never breaks "double-crop" at its hyphen. Heading balancing
// (text-wrap: balance) will otherwise split one crop in two: "Wheat / double-" over "crop soybean".
// Returns a fragment, so it sits inside any heading or paragraph. The text is unchanged, which is
// why aria-labels built from the same string need no change.

import { Fragment } from "react";

const DOUBLE_CROP = /(double-crop)/i;

export function RotationName({ name }: { name: string }) {
  // split() with one capture group puts every match at an odd index.
  const parts = name.split(DOUBLE_CROP);
  if (parts.length === 1) return <>{name}</>;
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="whitespace-nowrap">
            {part}
          </span>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}
