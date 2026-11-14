import { Placeholder } from "@/components/shared/Placeholder";
import type { Finding, Glossary } from "@/lib/types";

export type FindingCardProps = { finding: Finding; glossary: Glossary };

export function FindingCard({ finding }: FindingCardProps) {
  return <Placeholder name={finding.headline} />;
}
