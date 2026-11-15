// A rotation or crop name in running text. A line may break between its words but never inside a
// hyphenated one, so "double-crop soybean" is never cut to "double-" and "crop soybean". The text
// itself is unchanged (same characters for search, copy and screen readers).

const HYPHENATED = /(\w+(?:-\w+)+)/;

export function RotationName({ name }: { name: string }) {
  // Splitting on a capture group puts the hyphenated words at the odd indexes.
  const parts = name.split(HYPHENATED);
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
