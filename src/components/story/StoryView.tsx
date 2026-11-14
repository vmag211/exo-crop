import { Placeholder } from "@/components/shared/Placeholder";
import type { LoadedField } from "@/lib/content";
import type { Glossary } from "@/lib/types";

export type StoryViewProps = { field: LoadedField; glossary: Glossary };

export function StoryView({ field }: StoryViewProps) {
  return <Placeholder name={`Field story: ${field.name}`} />;
}
