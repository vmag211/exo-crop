"use client";

import { Placeholder } from "@/components/shared/Placeholder";
import type { LoadedField } from "@/lib/content";

export type AskViewProps = { field: LoadedField };

export function AskView({ field }: AskViewProps) {
  return <Placeholder name={`Ask Exo Crop: ${field.name}`} />;
}
