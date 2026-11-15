// "Not enough data", with the reason for this field: which public service had nothing for this spot,
// or which coverage limit applies outside the United States. Server-safe (no hooks).

import type { ReactNode } from "react";

import { fieldInfo, type FieldPart } from "@/components/shared/fieldMeta";
import { NotEnoughDataView } from "@/components/shared/NotEnoughDataView";
import type { LoadedField } from "@/lib/content";

/**
 * A quiet empty block for one part of the field pages. It says plainly why the part is empty
 * (from the field's `_meta`), and `children` can add what the grower can do instead.
 * Say "Not enough data" rather than showing a made-up number.
 */
export function NotEnoughData({
  field,
  part,
  title,
  children,
  className,
}: {
  field: LoadedField;
  /** Which part of the analysis is empty: decides which services are named as the reason. */
  part: FieldPart;
  /** Default: "Not enough data" in the reader's language. */
  title?: string;
  /** An extra sentence or two after the reason. */
  children?: ReactNode;
  className?: string;
}) {
  // Only the small FieldInfo goes to the client part, which words the reason in the reader's language.
  return (
    <NotEnoughDataView info={fieldInfo(field)} part={part} title={title} className={className}>
      {children}
    </NotEnoughDataView>
  );
}
