// The heading block that opens each section of /honduras: a mono eyebrow, an h2 and one lede.
// Server-safe. For cream sections only: the lede is deep teal text.

export function SectionHeading({
  id,
  eyebrow,
  title,
  lede,
  className = "",
}: {
  id: string;
  eyebrow: string;
  title: string;
  lede?: string;
  className?: string;
}) {
  return (
    <div className={`max-w-3xl ${className}`}>
      <p className="eyebrow">{eyebrow}</p>
      <h2 id={id} className="mt-3 text-h1">
        {title}
      </h2>
      {lede ? <p className="mt-4 text-lede text-loam-2">{lede}</p> : null}
    </div>
  );
}
