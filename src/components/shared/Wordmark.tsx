// Exo Crop wordmark: a disc (the planet) with three curved rows (a field seen from orbit), then the
// name in Geist 600. "From orbit to the furrow." Tone `dark` is for cream and white backgrounds,
// `light` is white on a dark teal one.

export function Wordmark({ size = "md", tone = "dark" }: { size?: "md" | "lg"; tone?: "dark" | "light" }) {
  const px = size === "lg" ? 36 : 28;
  const light = tone === "light";
  return (
    <span
      className={`inline-flex items-center gap-2.5 font-display font-semibold tracking-[-0.03em] ${
        size === "lg" ? "text-[28px]" : "text-[20px]"
      } ${light ? "text-paper" : "text-loam"}`}
    >
      <svg aria-hidden="true" width={px} height={px} viewBox="0 0 32 32" fill="none" strokeLinecap="round">
        <circle cx="16" cy="16" r="14" fill={light ? "var(--color-paper)" : "var(--color-teal)"} />
        <g stroke={light ? "var(--color-teal-deep)" : "var(--color-paper)"} strokeWidth="1.9">
          <path d="M7.2 12.6Q16 8 24.8 12.6" />
          <path d="M5.8 18.2Q16 12.4 26.2 18.2" />
          <path d="M8.2 23.6Q16 18.8 23.8 23.6" />
        </g>
      </svg>
      Exo Crop
    </span>
  );
}
