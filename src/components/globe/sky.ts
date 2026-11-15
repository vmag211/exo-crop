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

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
