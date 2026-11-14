"use client";

import { Placeholder } from "@/components/shared/Placeholder";
import type { LoadedField } from "@/lib/content";
import type { Glossary } from "@/lib/types";

export type PlantViewProps = { field: LoadedField; glossary: Glossary };

export function PlantView({ field }: PlantViewProps) {
  return <Placeholder name={`When to plant: ${field.planting.crop}`} />;
}
