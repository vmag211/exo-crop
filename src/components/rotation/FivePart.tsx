import { Placeholder } from "@/components/shared/Placeholder";
import type { Strategy } from "@/lib/types";

/**
 * The five-part explanation of one rotation, in order: Why we suggest it; The evidence (ruled
 * table: fact, value with unit in mono, source with years); What you gain; What we don't know;
 * Check with your extension agent (clay-tinted box). Server-safe. Used by the rotation sheet
 * and by /honduras. Foundation stub.
 */
export type FivePartProps = {
  strategy: Strategy;
  /** Heading level for the five section titles (default 2). */
  headingLevel?: 2 | 3;
  /** Who to check with; Honduras passes "your local extension technician". */
  expertLabel?: string;
};

export function FivePart({ strategy }: FivePartProps) {
  return <Placeholder name={`Five-part explanation: ${strategy.name}`} />;
}
