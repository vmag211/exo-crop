"use client";

// The button that ends the field story. A client component only so the active what-if scenario
// (?scenario=) travels with the grower to Compare, as on every other workspace link.
// Reads the URL, so it must sit inside a Suspense boundary: use CompareLinkStatic as the fallback.
// `variant` is "primary" (teal fill) on a light page and "inverse" (white fill, teal-deep text) on
// the dark band that ends the story. Colours live in Button.tsx, which beats the base `a` colour.

import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { buttonClass, type ButtonVariant } from "@/components/shared/Button";
import { Icon } from "@/components/shared/Icon";
import { fieldHref } from "@/components/shared/nav";
import { useT } from "@/lib/i18n/client";

type CompareVariant = Extract<ButtonVariant, "primary" | "inverse">;

export function CompareLink({ fieldId, variant = "primary" }: { fieldId: string; variant?: CompareVariant }) {
  const scenario = useSearchParams().get("scenario");
  return <CompareLinkStatic fieldId={fieldId} scenario={scenario} variant={variant} />;
}

/** The same button without reading the URL (no scenario until the URL is known). */
export function CompareLinkStatic({
  fieldId,
  scenario,
  variant = "primary",
}: {
  fieldId: string;
  scenario?: string | null;
  variant?: CompareVariant;
}) {
  const t = useT();
  return (
    <Link href={fieldHref(fieldId, { view: "compare", scenario })} className={buttonClass(variant, "lg", "pe-5")}>
      {t("story.compareRotations")}
      <Icon name="arrowRight" />
    </Link>
  );
}
