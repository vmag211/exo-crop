// Exo Crop wordmark: an orbit ring over three furrows. "From orbit to the furrow."

export function Wordmark({ size = "md" }: { size?: "md" | "lg" }) {
  const px = size === "lg" ? 34 : 26;
  return (
    <span className={`inline-flex items-center gap-2.5 font-display font-semibold tracking-tight text-loam ${size === "lg" ? "text-[28px]" : "text-[20px]"}`}>
      <svg aria-hidden="true" width={px} height={px} viewBox="0 0 32 32" fill="none" strokeLinecap="round">
        <circle cx="16" cy="16" r="13" stroke="var(--color-field-green)" strokeWidth="1.8" />
        <path d="M7.5 19.5c5.5-3.2 11.5-3.2 17 0" stroke="var(--color-field-green)" strokeWidth="1.8" />
        <path d="M9.5 23.500c4.3-2.3 8.7-2.3 13 0" stroke="var(--color-sage)" strokeWidth="1.8" />
        <path d="M6.5 15c6.3-3.8 12.7-3.8 19 0" stroke="var(--color-wheat)" strokeWidth="1.8" />
        <circle cx="23.5" cy="6.5" r="2.2" fill="var(--color-clay)" />
      </svg>
      Exo Crop
    </span>
  );
}
