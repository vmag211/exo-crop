"use client";

// "Save this setup": sits beside Reset in the priorities panel. For a signed-in grower it saves the six
// priority weights, the limit switches and the climate what-if for this field (src/lib/saved), and says
// so. Signed out it is a quiet link to sign in that brings the grower back to this same page. It shows
// nothing at all while the browser has not yet checked for a session, or when saving is not set up, so
// the page looks exactly as it did before accounts. Nothing here runs during render: the save is sent
// only from the click handler.

import { useRef, useState } from "react";

import type { Choices } from "@/components/compare/compareState";
import { SignInLink } from "@/components/saved/SignInLink";
import { Icon } from "@/components/shared/Icon";
import { useT } from "@/lib/i18n/client";
import { saveFieldConfig, useSession, type SavedReason } from "@/lib/saved";

// The same look as the Reset button in PriorityPanel: a small teal text button with an underline.
// While it is saving or saved it is aria-disabled (not disabled), so keyboard focus stays on it.
const TEXT_BUTTON =
  "inline-flex shrink-0 items-center gap-1.5 rounded-md px-1 text-small font-medium text-teal underline decoration-sage pointer-coarse:min-h-11 underline-offset-4 transition-colors duration-150 not-aria-disabled:hover:text-loam aria-disabled:cursor-default aria-disabled:text-muted aria-disabled:no-underline";

/** What was last sent for which setup: the status below only counts while the setup is still the same. */
type Outcome = { snapshot: string } & ({ kind: "saved" } | { kind: "error"; reason: SavedReason });

/** A small bookmark, drawn like the shared icons (24 px grid, round line). */
function BookmarkIcon() {
  return (
    <svg
      aria-hidden="true"
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d="M7 4h10v16l-5-3.5L7 20V4Z" />
    </svg>
  );
}

export function SaveSetupControl({
  fieldId,
  choices,
  scenarioKey,
}: {
  fieldId: string;
  choices: Choices;
  /** The active what-if's key, or null for today. */
  scenarioKey: string | null;
}) {
  const t = useT();
  const session = useSession();
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const inFlight = useRef(false);

  if (!session.ready || !session.configured) return null;

  if (!session.user) {
    return <SignInLink className={TEXT_BUTTON}>{t("saved.compare.signIn")}</SignInLink>;
  }

  const snapshot = JSON.stringify({ fieldId, weights: choices.weights, limits: choices.limits, scenario: scenarioKey });
  const saved = outcome?.kind === "saved" && outcome.snapshot === snapshot;
  const failed = outcome?.kind === "error" && outcome.snapshot === snapshot ? outcome.reason : null;
  // Saving is not set up: the control has no purpose, so it goes away like it does before sign-in.
  if (failed === "unconfigured") return null;

  const onSave = async () => {
    // The button is aria-disabled (still focusable) while saving or saved, so a click can still arrive.
    if (inFlight.current || saved) return;
    inFlight.current = true;
    setPending(true);
    const sent = snapshot;
    let next: Outcome;
    try {
      const result = await saveFieldConfig(fieldId, {
        compare: { weights: { ...choices.weights }, limits: { ...choices.limits }, scenario: scenarioKey },
      });
      next = result.ok ? { kind: "saved", snapshot: sent } : { kind: "error", reason: result.reason, snapshot: sent };
    } catch {
      next = { kind: "error", reason: "failed", snapshot: sent };
    }
    inFlight.current = false;
    setPending(false);
    setOutcome(next);
  };

  const errorText =
    failed === "offline"
      ? t("saved.error.offline")
      : failed === "signed-out"
        ? t("saved.error.signedOut")
        : failed
          ? t("saved.error.failed")
          : null;

  return (
    <span className="inline-flex items-center">
      <button type="button" onClick={onSave} aria-disabled={pending || saved || undefined} className={TEXT_BUTTON}>
        <BookmarkIcon />
        {pending ? t("saved.compare.saving") : t("saved.compare.save")}
      </button>
      <span aria-live="polite">
        {saved ? (
          <span className="ml-3 inline-flex items-center gap-1.5 text-small text-loam-2">
            <Icon name="check" size={16} className="text-teal" />
            {t("saved.compare.saved")}
          </span>
        ) : errorText ? (
          <span className="ml-3 inline-flex items-center gap-1.5 text-small text-loam-2">
            <Icon name="alert" size={16} className="text-clay" />
            <span>
              {errorText}
              {failed === "signed-out" ? (
                <>
                  {" "}
                  <SignInLink className="font-medium text-teal underline decoration-sage underline-offset-4 hover:text-loam">
                    {t("saved.error.signInAgain")}
                  </SignInLink>
                </>
              ) : null}
            </span>
          </span>
        ) : null}
      </span>
    </span>
  );
}
