"use client";

import { Placeholder } from "@/components/shared/Placeholder";
import type { LoadedField, LoadedMapLayer } from "@/lib/content";
import type { FieldIndex, MapLayerId } from "@/lib/types";

/** `fields`: the demo fields (clicking one opens its story). `layers`: data/maps/*.json by id. */
export type MapViewProps = {
  field: LoadedField;
  fields: FieldIndex;
  layers: Partial<Record<MapLayerId, LoadedMapLayer>>;
};

export function MapView({ field }: MapViewProps) {
  return <Placeholder name={`Map and what-ifs: ${field.name}`} />;
}
