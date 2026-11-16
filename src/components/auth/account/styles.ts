// Class names shared by the pieces of My fields. Written out in full so Tailwind's scanner finds them.

/** The confirming button of a destructive step: clay fill, white text (4.9:1 on paper, enough for 15 px medium text). */
export const DANGER_CLASS =
  "inline-flex h-10 items-center justify-center rounded-control border border-transparent bg-clay px-4 text-[15px] font-medium " +
  "tracking-[-0.01em] text-paper transition-colors duration-150 not-disabled:hover:bg-loam disabled:cursor-not-allowed disabled:opacity-60";

/** A quiet text button (Rename, Remove): no box, underlined on hover; 44 px tall under a finger. Add a text colour. */
export const QUIET_CLASS =
  "inline-flex h-9 items-center rounded-control px-2 pointer-coarse:h-11 text-small font-medium tracking-[-0.01em] underline-offset-4 " +
  "transition-colors duration-150 hover:underline disabled:cursor-not-allowed disabled:opacity-60";
