"use client";

// The Suspense fallback of the rotation page: FieldLoading with its label in the page language.

import { FieldLoading } from "@/components/shared/FieldLoading";
import { useT } from "@/lib/i18n/client";

export function RotationLoading() {
  const t = useT();
  return <FieldLoading label={t("rotation.loading")} />;
}
