"use client";

import { Placeholder } from "@/components/shared/Placeholder";

/**
 * The interactive light globe (same look as the descent): draggable, slowly turning, sunlit
 * NASA Blue Marble on a pale sky-to-cream background. Used on /data. Foundation stub.
 * Reduced motion: no auto-rotation. No WebGL: a still image.
 */
export type GlobeProps = {
  className?: string;
  /** Places to mark with a labelled dot. */
  markers?: { lat: number; lon: number; label: string }[];
  /** Where the globe faces at first. Defaults to North Carolina. */
  focus?: { lat: number; lon: number };
};

export function Globe(_props: GlobeProps) {
  void _props;
  return <Placeholder name="Globe" />;
}
