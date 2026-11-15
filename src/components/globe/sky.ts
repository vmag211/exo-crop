// Shared look for the globe and the descent: a pale sky-to-cream background and a soft halo.

/** Pale sky at the top, through paper, down to cream. Tokens only. */
export const SKY_BACKGROUND =
  "linear-gradient(180deg, color-mix(in srgb, var(--color-sky) 24%, var(--color-paper)) 0%, " +
  "color-mix(in srgb, var(--color-sky) 8%, var(--color-paper)) 48%, var(--color-cream) 100%)";

/**
 * The atmosphere glow just outside the disk. Drawn on an element whose half-width is the disk
 * radius times HALO_RATIO, so the disk edge sits at 1 / HALO_RATIO of the gradient.
 */
export const HALO_RATIO = 1.22;
export const HALO_BACKGROUND =
  "radial-gradient(circle closest-side, color-mix(in srgb, var(--color-sky) 46%, transparent) 78%, " +
  "color-mix(in srgb, var(--color-sky) 30%, transparent) 82%, " +
  "color-mix(in srgb, var(--color-sky) 10%, transparent) 91%, transparent 100%)";

/**
 * The dark-tone halo: a soft sky and teal-soft glow that fades to transparent, for a globe that
 * sits straight on a deep teal section with no frame. Drawn on an element whose half-width is the
 * disk radius times HALO_DARK_RATIO, so the disk edge sits at 1 / HALO_DARK_RATIO (66.7%) of the
 * gradient. Transparent inside the disk, so a zoomed-in globe that fades out at the frame shows the
 * section colour behind it, not a haze. Tokens only.
 */
export const HALO_DARK_RATIO = 1.5;
export const HALO_DARK =
  "radial-gradient(circle closest-side, transparent 56%, " +
  "color-mix(in srgb, var(--color-sky) 32%, transparent) 62%, " +
  "color-mix(in srgb, var(--color-teal-soft) 30%, transparent) 66.5%, " +
  "color-mix(in srgb, var(--color-sky) 17%, transparent) 72%, " +
  "color-mix(in srgb, var(--color-sky) 7%, transparent) 84%, transparent 100%)";

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
