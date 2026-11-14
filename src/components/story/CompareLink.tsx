"use client";

// The primary button that ends the field story. A client component only so the active what-if
// scenario (?scenario=) travels with the grower to Compare, as on every other workspace link.
// Reads the URL, so it must sit inside a Suspense boundary: use CompareLinkStatic as the fallback.

import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { buttonClass } from "@/components/shared/Button";
import { Icon } from "@/components/shared/Icon";
import { fieldHref } from "@/components/shared/nav";

// The two `!` classes: globals.css styles `a` (field-green text) and `:focus-visible` (6 px radius)
// in unlayered rules, and unlayered rules beat Tailwind's utility layer. Without them this link
// would be green text on a green button, and its corners would jump on keyboard focus.
const CLASS = buttonClass("primary", "md", "pe-4 text-paper! rounded-control!");

export function CompareLink({ fieldId }: { fieldId: string }) {
  const scenario = useSearchParams().get("scenario");
  return <CompareLinkStatic fieldId={fieldId} scenario={scenario} />;
}

/** The same button without reading the URL (no scenario until the URL is known). */
export function CompareLinkStatic({ fieldId, scenario }: { fieldId: string; scenario?: string | null }) {
  return (
    <Link href={fieldHref(fieldId, { view: "compare", scenario })} className={CLASS}>
      Compare rotations for this field
      <Icon name="arrowRight" />
    </Link>
  );
}
