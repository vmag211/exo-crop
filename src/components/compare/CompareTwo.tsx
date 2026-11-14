"use client";

import { Placeholder } from "@/components/shared/Placeholder";
import type { Region } from "@/components/shared/seasons";
import type { RankedStrategy } from "@/lib/ranking";

/** Two ranked rotations side by side with the differences highlighted. */
export type CompareTwoProps = {
  a: RankedStrategy;
  b: RankedStrategy;
  fieldId: string;
  region?: Region;
  /** Active scenario key, carried on links. */
  scenario?: string | null;
  onClose: () => void;
};

export function CompareTwo({ a, b }: CompareTwoProps) {
  return <Placeholder name={`Compare two: ${a.name} and ${b.name}`} />;
}
