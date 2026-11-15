"use client";

// The part of NotEnoughData that needs the language: it words the reason from the field facts in the
// reader's language. A client component so NotEnoughData itself stays usable from Server and Client
// Components alike; the props are plain data (FieldInfo is a small object), never the whole field.

import type { ReactNode } from "react";

import { notEnoughDataReason, type FieldInfo, type FieldPart } from "@/components/shared/fieldMeta";
import { EmptyState } from "@/components/shared/States";
import { useLocale } from "@/lib/i18n/client";

export function NotEnoughDataView({
  info,
  part,
  title,
  children,
  className,
}: {
  info: FieldInfo;
  part: FieldPart;
  title?: string;
  children?: ReactNode;
  className?: string;
}) {
  const reason = notEnoughDataReason(info, part, useLocale());
  return (
    <EmptyState title={title} className={className}>
      <p>{reason}</p>
      {children ? <div className="mt-2">{children}</div> : null}
    </EmptyState>
  );
}
