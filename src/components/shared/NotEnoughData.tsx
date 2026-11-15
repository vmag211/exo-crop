// "Not enough data", with the reason for this field: which public service had nothing for this spot,
// or which coverage limit applies outside the United States. Server-safe (no hooks).

import type { ReactNode } from "react";

import { fieldInfo, notEnoughDataReason, type FieldPart } from "@/components/shared/fieldMeta";
import { EmptyState } from "@/components/shared/States";
import type { LoadedField } from "@/lib/content";

/**
 * A quiet empty block for one part of the field pages. It says plainly why the part is empty
 * (from the field's `_meta`), and `children` can add what the grower can do instead.
 * Say "Not enough data" rather than showing a made-up number.
 */
export function NotEnoughData({
  field,
  part,
  title = "Not enough data",
  children,
  className,
}: {
  field: LoadedField;
  /** Which part of the analysis is empty: decides which services are named as the reason. */
  part: FieldPart;
  title?: string;
  /** An extra sentence or two after the reason. */
  children?: ReactNode;
  className?: string;
}) {
  const reason = notEnoughDataReason(fieldInfo(field), part);
  return (
    <EmptyState title={title} className={className}>
      <p>{reason}</p>
      {children ? <div className="mt-2">{children}</div> : null}
    </EmptyState>
  );
}
