"use client";

// The account side of My fields: who is signed in, Sign out, and "Delete my saved data" with an in-place
// confirmation (no browser dialog). Deleting removes the saved fields and setups only; the sign-in stays.

import { useEffect, useRef, useState } from "react";

import { DANGER_CLASS } from "@/components/auth/account/styles";
import { buttonClass } from "@/components/shared/Button";
import { Card } from "@/components/shared/Card";
import { useT } from "@/lib/i18n/client";
import { deleteAllMyData, signOut, type SavedReason } from "@/lib/saved";

type Pending = "signOut" | "delete" | null;
type Failure = { what: "signOut" | "delete"; reason: SavedReason } | null;

export function AccountPanel({
  email,
  onDeleted,
  onAnnounce,
  onSignedOut,
}: {
  email: string | null;
  /** Called after a successful sign-out, just before the page shows its signed-out state (it takes focus). */
  onSignedOut: () => void;
  /** Called once every saved field and setup is gone, so the page can clear its cards. */
  onDeleted: () => void;
  /** Says something in the page's polite live region. */
  onAnnounce: (message: string) => void;
}) {
  const t = useT();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const [failure, setFailure] = useState<Failure>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const noButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  // "Cancel" takes focus when the confirmation opens; "Delete my saved data" gets it back when it closes.
  useEffect(() => {
    if (confirming) noButton.current?.focus();
    else if (restoreFocus.current) {
      restoreFocus.current = false;
      deleteButton.current?.focus();
    }
  }, [confirming]);

  function closeConfirm() {
    restoreFocus.current = true;
    setConfirming(false);
  }

  async function runDelete() {
    setPending("delete");
    setFailure(null);
    const r = await deleteAllMyData();
    setPending(null);
    if (!r.ok) {
      setFailure({ what: "delete", reason: r.reason });
      return;
    }
    onDeleted();
    onAnnounce(t("auth.account.delete.done"));
    closeConfirm();
  }

  async function runSignOut() {
    setPending("signOut");
    setFailure(null);
    let r: Awaited<ReturnType<typeof signOut>>;
    try {
      r = await signOut();
    } catch {
      r = { ok: false, reason: "failed", message: "" };
    }
    if (r.ok) {
      // The page swaps to its signed-out state and this panel goes away, so ask it to move focus there.
      onSignedOut();
      return;
    }
    setPending(null);
    setFailure({ what: "signOut", reason: r.reason });
  }

  return (
    <aside id="account" aria-labelledby="account-panel-title" className="scroll-mt-24 lg:sticky lg:top-24 lg:self-start">
      <Card padded={false} className="space-y-6 p-5 sm:p-6">
        <div>
          <h2 id="account-panel-title" className="text-h3">
            {t("auth.account.section.account")}
          </h2>
          <dl className="mt-4">
            <dt className="text-caption text-muted">{t("auth.account.email")}</dt>
            <dd className="mt-0.5 break-all text-base font-medium text-loam">{email ?? "-"}</dd>
          </dl>
          <button
            type="button"
            className={buttonClass("secondary", "sm", "mt-4")}
            onClick={runSignOut}
            disabled={pending !== null}
            aria-busy={pending === "signOut"}
          >
            {t("auth.account.signOut")}
          </button>
          {/* Every failed sign-out is said; offline gets its own words. */}
          {failure?.what === "signOut" ? (
            <p role="alert" className="mt-2 text-small text-clay">
              {failure.reason === "offline" ? t("auth.account.offline.title") : t("auth.nav.signOutFailed")}
            </p>
          ) : null}
        </div>

        <div className="rounded-control border border-clay/40 p-4">
          <h3 className="text-base font-semibold tracking-[-0.01em] text-loam">{t("auth.account.delete.title")}</h3>
          <p className="mt-1 text-small text-loam-2">{t("auth.account.delete.body")}</p>

          {confirming ? (
            <div
              role="group"
              aria-labelledby="delete-confirm-text"
              className="mt-3"
              onKeyDown={(event) => {
                if (event.key === "Escape" && pending === null) {
                  event.stopPropagation();
                  closeConfirm();
                }
              }}
            >
              <p id="delete-confirm-text" className="text-small font-medium text-loam">
                {t("auth.account.delete.confirm")}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={DANGER_CLASS} onClick={runDelete} disabled={pending !== null} aria-busy={pending === "delete"}>
                  {t("auth.account.delete.yes")}
                </button>
                <button
                  ref={noButton}
                  type="button"
                  className={buttonClass("secondary", "sm")}
                  onClick={closeConfirm}
                  disabled={pending !== null}
                >
                  {t("auth.account.delete.no")}
                </button>
              </div>
              {failure?.what === "delete" ? (
                <p role="alert" className="mt-2 text-small text-clay">
                  {t("auth.account.delete.failed")}
                </p>
              ) : null}
            </div>
          ) : (
            <button
              ref={deleteButton}
              type="button"
              className={buttonClass("secondary", "sm", "mt-3")}
              onClick={() => {
                setFailure(null);
                setConfirming(true);
              }}
            >
              {t("auth.account.delete.button")}
            </button>
          )}
        </div>
      </Card>
    </aside>
  );
}
