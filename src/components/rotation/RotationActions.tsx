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
import { useT } from "@/lib/i18n/client";

type ActionProps = { fieldId: string; strategyName: string };

function Actions({ fieldId, strategyName, scenario }: ActionProps & { scenario: string | null }) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Link href={fieldHref(fieldId, { view: "plant", scenario })} className={buttonClass("primary", "md")}>
        <Icon name="calendar" />
        {t("rotation.actions.plan")}
      </Link>
      <Link
        href={fieldHref(fieldId, { view: "ask", scenario, q: t("rotation.actions.question", { name: strategyName }) })}
        className={buttonClass("secondary", "md")}
      >
        <Icon name="chat" />
        {t("rotation.actions.ask")}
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

// "Back to compare" sits in the teal-deep hero of the sheet, so it is the inverse button (white fill,
// teal-deep text).
function Back({ fieldId, scenario }: { fieldId: string; scenario: string | null }) {
  const t = useT();
  return (
    <Link href={fieldHref(fieldId, { view: "compare", scenario })} className={buttonClass("inverse", "sm")}>
      <Icon name="arrowLeft" size={16} />
      {t("rotation.back")}
    </Link>
  );
}

function BackWithScenario({ fieldId }: { fieldId: string }) {
  return <Back fieldId={fieldId} scenario={useSearchParams().get("scenario")} />;
}

/** "Back to compare", in the sheet's hero. */
export function BackToCompare({ fieldId }: { fieldId: string }) {
  return (
    <Suspense fallback={<Back fieldId={fieldId} scenario={null} />}>
      <BackWithScenario fieldId={fieldId} />
    </Suspense>
  );
}
