"use client";

import { Placeholder } from "@/components/shared/Placeholder";

/**
 * The five named scenarios (components/shared/scenarios.ts) as a radio group. Choosing one sets
 * ?scenario=<key> on the current URL (router.replace, scroll kept); "Today" removes the param.
 * Also offers "See how the rotations compare" -> fieldHref(fieldId, { view: "compare", scenario }).
 */
export type ScenarioPickerProps = { fieldId: string; activeKey: string };

export function ScenarioPicker({ activeKey }: ScenarioPickerProps) {
  return <Placeholder name={`Scenarios: ${activeKey}`} />;
}
