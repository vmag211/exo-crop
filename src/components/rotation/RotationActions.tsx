"use client";

// The sheet's links and buttons. They read ?scenario= so an active what-if travels with the grower
// (through fieldHref). The page is prerendered, so useSearchParams sits inside Suspense, and the
// fallback is the same markup for today, so nothing jumps when the real value arrives.

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { ShareLinkButton } from "@/components/rotation/ShareLinkButton";
import { buttonClass } from "@/components/shared/Button";
import { Icon } from "@/components/shared/Icon";
import { fieldHref } from "@/components/shared/nav";

type ActionProps = { fieldId: string; strategyName: string };

function Actions({ fieldId, strategyName, scenario }: ActionProps & { scenario: string | null }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Link href={fieldHref(fieldId, { view: "plant", scenario })} className={buttonClass("primary", "md", "text-paper!")}>
        <Icon name="calendar" />
        Plan the planting
      </Link>
      <Link
        href={fieldHref(fieldId, { view: "ask", scenario, q: `What should I know about ${strategyName} on my field?` })}
        className={buttonClass("secondary", "md", "text-loam!")}
      >
        <Icon name="chat" />
        Ask about this
      </Link>
      <ShareLinkButton />
    </div>
  );
}

function ActionsWithScenario(props: ActionProps) {
  return <Actions {...props} scenario={useSearchParams().get("scenario")} />;
}

export function RotationActions(props: ActionProps) {
  return (
    <Suspense fallback={<Actions {...props} scenario={null} />}>
      <ActionsWithScenario {...props} />
    </Suspense>
  );
}

function Back({ fieldId, scenario }: { fieldId: string; scenario: string | null }) {
  return (
    <Link
      href={fieldHref(fieldId, { view: "compare", scenario })}
      className="inline-flex h-10 items-center gap-1.5 rounded-control pr-3 text-[15px] font-medium text-field-green no-underline transition-colors duration-150 hover:text-loam!"
    >
      <Icon name="arrowLeft" />
      Back to compare
    </Link>
  );
}

function BackWithScenario({ fieldId }: { fieldId: string }) {
  return <Back fieldId={fieldId} scenario={useSearchParams().get("scenario")} />;
}

/** "Back to compare", above the sheet. */
export function BackToCompare({ fieldId }: { fieldId: string }) {
  return (
    <Suspense fallback={<Back fieldId={fieldId} scenario={null} />}>
      <BackWithScenario fieldId={fieldId} />
    </Suspense>
  );
}
