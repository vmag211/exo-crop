import { Placeholder } from "@/components/shared/Placeholder";
import type { LoadedField } from "@/lib/content";
import type { Glossary, Strategy } from "@/lib/types";

export type RotationSheetProps = { field: LoadedField; strategy: Strategy; glossary: Glossary };

export function RotationSheet({ strategy }: RotationSheetProps) {
  return <Placeholder name={`One rotation, explained: ${strategy.name}`} />;
}
