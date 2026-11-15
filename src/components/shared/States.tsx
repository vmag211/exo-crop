"use client";

// Loading, empty and error states: calm, plain words, same shape everywhere.

import type { ReactNode } from "react";

import { Icon } from "@/components/shared/Icon";
import { useT } from "@/lib/i18n/client";

export function LoadingState({ label, className = "" }: { label?: string; className?: string }) {
  const t = useT();
  return (
    <div role="status" aria-live="polite" className={`flex items-center gap-3 text-small text-loam-2 ${className}`}>
      <span aria-hidden="true" className="relative flex size-2.5">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-teal/40" />
        <span className="relative inline-flex size-2.5 rounded-full bg-teal" />
      </span>
      <span>{label ?? t("shared.loading")}…</span>
    </div>
  );
}

/** A quiet block for "Not enough data" and the reason why: a dashed outline, so it reads as a gap, not a result. */
export function EmptyState({
  title,
  children,
  className = "",
}: {
  title?: string;
  /** Say plainly why, and what the grower can do instead. */
  children?: ReactNode;
  className?: string;
}) {
  const t = useT();
  return (
    <div className={`flex items-start gap-3 rounded-control border border-dashed border-line bg-paper/70 px-4 py-3.5 ${className}`}>
      <Icon name="info" size={20} className="mt-0.5 text-muted" />
      <div className="min-w-0 flex-1">
        <p className="font-medium tracking-[-0.01em] text-loam">{title ?? t("shared.notEnoughData")}</p>
        {children ? <div className="mt-1 text-base text-loam-2">{children}</div> : null}
      </div>
    </div>
  );
}

export function ErrorState({
  title,
  children,
  action,
  className = "",
}: {
  title?: string;
  children?: ReactNode;
  /** Usually a "Try again" button. */
  action?: ReactNode;
  className?: string;
}) {
  const t = useT();
  return (
    <div role="alert" className={`flex items-start gap-3 rounded-control border border-clay bg-paper px-4 py-3.5 ${className}`}>
      <Icon name="alert" className="mt-0.5 text-clay" />
      <div className="min-w-0 flex-1">
        <p className="font-medium tracking-[-0.01em] text-loam">{title ?? t("shared.somethingWrong")}</p>
        {children ? <div className="mt-1 text-base text-loam-2">{children}</div> : null}
        {action ? <div className="mt-3">{action}</div> : null}
      </div>
    </div>
  );
}
