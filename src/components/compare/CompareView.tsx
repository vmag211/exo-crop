"use client";

import { Placeholder } from "@/components/shared/Placeholder";
import type { FieldScenarios, LoadedField } from "@/lib/content";
import type { Glossary } from "@/lib/types";

/** `scenarios`: this field's slice of data/scenarios.json (scenarioKey -> strategyId -> scores). */
export type CompareViewProps = { field: LoadedField; scenarios: FieldScenarios; glossary: Glossary };

export function CompareView({ field }: CompareViewProps) {
  return <Placeholder name={`Compare rotations: ${field.name}`} />;
}
