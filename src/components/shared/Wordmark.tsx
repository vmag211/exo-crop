// Exo Crop wordmark: a disc (the planet) with furrows running to a horizon (a field seen from orbit),
// then the name in Geist 600. "From orbit to the furrow." Tone `dark` is for cream and white backgrounds,
// `light` is white on a dark teal one.

export function Wordmark({ size = "md", tone = "dark" }: { size?: "md" | "lg"; tone?: "dark" | "light" }) {
  const px = size === "lg" ? 36 : 28;
  const light = tone === "light";
  return (
    <span
      className={`inline-flex items-center gap-2.5 whitespace-nowrap font-display font-semibold tracking-[-0.03em] ${
        size === "lg" ? "text-[28px]" : "text-[20px]"
      } ${light ? "text-paper" : "text-loam"}`}
    >
      <svg aria-hidden="true" width={px} height={px} viewBox="0 0 32 32" fill="none" strokeLinecap="round">
        <circle cx="16" cy="16" r="14" fill={light ? "var(--color-paper)" : "var(--color-teal)"} />
        {/* A horizon, then furrows running away to it: a field seen from orbit, with a satellite above. */}
        <g stroke={light ? "var(--color-teal-deep)" : "var(--color-paper)"} strokeWidth="1.9">
          <path d="M4.5 14.6H27.5" />
          <path d="M14.1 16L8.8 25.5M15.4 16L13.2 25.5M16.6 16L18.8 25.5M17.9 16L23.2 25.5" />
        </g>
        <circle cx="21.5" cy="8.2" r="1.7" fill={light ? "var(--color-teal-deep)" : "var(--color-paper)"} />
      </svg>
      Exo Crop
    </span>
  );
}

// The same mark drawn large and quiet, for empty pages (not found, error): a planet with furrows
// running to a horizon, inside a tilted orbit, in hairlines. Decorative, so hidden from screen readers.
const ART_ROWS = [-3, -2, -1, 0, 1, 2, 3].map((k) => `M${360 + k * 10} 345L${360 + k * 50} 600`);

export function PlanetArt({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 720 720" fill="none" className={className}>
      <circle cx="360" cy="360" r="300" fill="var(--color-paper)" fillOpacity="0.55" stroke="var(--color-line)" strokeWidth="1.5" />
      <path d="M62 330H658" stroke="var(--color-line)" strokeWidth="1.5" />
      {ART_ROWS.map((d) => (
        <path key={d} d={d} stroke="var(--color-line)" strokeWidth="1.5" />
      ))}
      <ellipse cx="360" cy="360" rx="352" ry="120" transform="rotate(-18 360 360)" stroke="var(--color-teal)" strokeOpacity="0.35" strokeWidth="1.5" />
      <circle cx="662" cy="219" r="9" fill="var(--color-teal)" />
    </svg>
  );
}
