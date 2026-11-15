"use client";

// Tiny client components that put translated words into shared components that must stay usable from
// both Server and Client Components (their props are plain strings, so a server parent can render them).
// A client component renders on the server too (SSR): the language comes from the I18nProvider.

import { riskPhrase, riskWord } from "@/components/shared/format";
import { useLocale, useT } from "@/lib/i18n/client";
import type { MessageKey, Vars } from "@/lib/i18n/translate";
import type { RiskLevel } from "@/lib/types";

/** `<Tr k="shared.source" />`: one translated string (a fragment, so it sits inside any element). */
export function Tr({ k, vars }: { k: MessageKey; vars?: Vars }) {
  const t = useT();
  return <>{t(k, vars)}</>;
}

/**
 * The risk word of a level. With the default suffix "risk" it reads as the phrase ("High risk" /
 * "Riesgo alto", the word order of each language); with "" just the word ("High" / "Alto"); any other
 * suffix is appended as given.
 */
export function RiskWord({ level, suffix = "risk" }: { level: RiskLevel; suffix?: string }) {
  const locale = useLocale();
  if (suffix === "risk") return <>{riskPhrase(level, locale)}</>;
  return (
    <>
      {riskWord(level, locale)}
      {suffix ? ` ${suffix}` : ""}
    </>
  );
}
