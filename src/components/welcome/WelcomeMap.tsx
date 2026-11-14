"use client";

import { Placeholder } from "@/components/shared/Placeholder";
import type { CsbField, DemoFields } from "@/components/shared/routes";

/**
 * The welcome-page map (right column): the six counties from bundled outlines, no online tiles.
 * Controlled by its parent (welcome/FindField.tsx), which owns the search state.
 */
export type WelcomeMapProps = {
  /** The example fields: always drawn as labelled points; clicking one selects it. */
  demoFields: DemoFields;
  /** Where the last search landed; the map zooms to about 4 km around it. Null = six-county view. */
  focus: { lat: number; lon: number; label: string } | null;
  /** Field outlines near `focus` (from fieldsInBbox). */
  nearby: readonly CsbField[];
  /** True when `nearby` is sample data: the map must say "Sample outlines". */
  nearbyMock: boolean;
  /** True while nearby outlines are loading. */
  loading: boolean;
  /** csbid of the selected nearby field, or null. */
  selectedCsbid: string | null;
  onSelect: (csbid: string | null) => void;
  /** Called when an example-field point is clicked. */
  onSelectDemo: (fieldId: string) => void;
};

export function WelcomeMap(_props: WelcomeMapProps) {
  void _props;
  return <Placeholder name="Map of the six counties" />;
}
