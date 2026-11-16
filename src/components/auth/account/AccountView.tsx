"use client";

// My fields. Everything here runs in the browser, after the page has loaded: the session comes from
// useSession() and the saved items are read in an effect, so the server-rendered page stays static and
// nothing waits on the account service. Without an account, or when saving is not set up, the page says
// so calmly and points back to the fields, which work as they always did.

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { AccountPanel } from "@/components/auth/account/AccountPanel";
import { buildCards, type KnownField } from "@/components/auth/account/describe";
import { FieldCard } from "@/components/auth/account/FieldCard";
import { buttonClass } from "@/components/shared/Button";
import { Card } from "@/components/shared/Card";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/States";
import { useT } from "@/lib/i18n/client";
import {
  listFieldConfigs,
  listSavedFields,
  saveField,
  saveFieldConfig,
  useSession,
  type FieldConfig,
  type SavedField,
  type SavedReason,
} from "@/lib/saved";

/** How long the "Removed" bar offers Undo. */
const UNDO_MS = 10_000;

function subscribeOnline(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** True while the browser thinks it is online. The server render assumes online. */
function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

export function AccountView({ known }: { known: KnownField[] }) {
  const t = useT();
  const session = useSession();
  const online = useOnline();
  // After a successful sign-out the panel with the button is gone: keyboard focus moves to the signed-out heading.
  const focusSignedOut = useRef(false);
  const signedOutHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (session.ready && !session.user && focusSignedOut.current) {
      focusSignedOut.current = false;
      signedOutHeading.current?.focus();
    }
  }, [session.ready, session.user]);

  if (!session.configured) {
    return (
      <EmptyState title={t("auth.account.unconfigured.title")}>
        <p>{t("auth.account.unconfigured.body")}</p>
        <Link href="/#find" className={buttonClass("secondary", "md", "mt-4")}>
          {t("auth.account.empty.cta")}
        </Link>
      </EmptyState>
    );
  }

  if (!session.ready) {
    // Offline, the saved session can wait a long time: say so instead of spinning. The server render
    // assumes online, so it still shows the spinner and hydration matches.
    if (!online) {
      return (
        <EmptyState title={t("auth.account.offline.title")}>
          <p>{t("auth.account.offline.body")}</p>
        </EmptyState>
      );
    }
    return <LoadingState label={t("auth.account.loading")} className="min-h-[320px]" />;
  }

  if (!session.user) {
    return (
      <Card padded={false} className="max-w-xl p-5 sm:p-6">
        <h2 ref={signedOutHeading} tabIndex={-1} className="text-h3 outline-none">
          {t("auth.account.signedOut.title")}
        </h2>
        <p className="mt-2 text-base text-loam-2">{t("auth.account.signedOut.body")}</p>
        <Link href="/signin?next=%2Faccount" className={buttonClass("primary", "md", "mt-5")}>
          {t("auth.account.signedOut.cta")}
        </Link>
      </Card>
    );
  }

  // Keyed on the grower, so another sign-in starts from a clean page.
  return (
    <SignedIn
      key={session.user.id}
      email={session.user.email}
      known={known}
      onSignedOut={() => {
        focusSignedOut.current = true;
      }}
    />
  );
}

type Loaded = { phase: "ready"; fields: SavedField[]; configs: FieldConfig[] } | { phase: "error"; reason: SavedReason };
type Removed = { field: SavedField; name: string; config: FieldConfig | null };
type Announcement = { text: string; n: number };

/** Reads both lists. Never throws: any failure comes back as an error outcome. */
async function loadAll(): Promise<Loaded> {
  try {
    const [fields, configs] = await Promise.all([listSavedFields(), listFieldConfigs()]);
    if (!fields.ok) return { phase: "error", reason: fields.reason };
    if (!configs.ok) return { phase: "error", reason: configs.reason };
    return {
      phase: "ready",
      fields: Array.isArray(fields.data) ? fields.data : [],
      configs: Array.isArray(configs.data) ? configs.data : [],
    };
  } catch {
    return { phase: "error", reason: "failed" };
  }
}

function SignedIn({ email, known, onSignedOut }: { email: string | null; known: KnownField[]; onSignedOut: () => void }) {
  const t = useT();
  const online = useOnline();
  // null while the lists are being read. A try-again click bumps `attempt`, which runs the effect again.
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [removed, setRemoved] = useState<Removed | null>(null);
  const [undoing, setUndoing] = useState(false);
  // Set when Undo could not save the field or its setup; cleared whenever a new field is removed or Undo is tried again.
  const [undoFailed, setUndoFailed] = useState(false);
  const [announcement, setAnnouncement] = useState<Announcement>({ text: "", n: 0 });
  const listTop = useRef<HTMLParagraphElement>(null);
  const undoBar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    void loadAll().then((outcome) => {
      if (alive) setLoaded(outcome);
    });
    return () => {
      alive = false;
    };
  }, [attempt]);

  // The Removed bar goes away by itself, but not while Undo is working. If keyboard focus was on its Undo
  // button, it moves to the list first.
  useEffect(() => {
    if (!removed || undoing) return;
    const timer = window.setTimeout(() => {
      if (undoBar.current?.contains(document.activeElement)) listTop.current?.focus();
      setRemoved(null);
    }, UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [removed, undoing]);

  const byId = useMemo(() => new Map(known.map((field) => [field.id, field])), [known]);
  const ready = loaded?.phase === "ready" ? loaded : null;
  const cards = useMemo(() => (ready ? buildCards(ready.fields, ready.configs) : []), [ready]);
  const savedCount = ready ? ready.fields.filter((f) => typeof f?.fieldId === "string").length : 0;

  /** Says something in the page's polite live region; the n flips a hidden space so a repeat is read again. */
  function announce(text: string) {
    setAnnouncement((previous) => ({ text, n: previous.n + 1 }));
  }

  function changeFields(change: (fields: SavedField[]) => SavedField[]) {
    setLoaded((previous) => (previous?.phase === "ready" ? { ...previous, fields: change(previous.fields) } : previous));
  }

  function handleRenamed(field: SavedField) {
    changeFields((fields) => fields.map((f) => (f.fieldId === field.fieldId ? field : f)));
    announce(t("auth.account.renamed"));
  }

  function handleRemoved(field: SavedField, name: string, config: FieldConfig | null) {
    // One update drops the field and its setup together, so no "setup only" card is left behind.
    setLoaded((previous) =>
      previous?.phase === "ready"
        ? {
            ...previous,
            fields: previous.fields.filter((f) => f.fieldId !== field.fieldId),
            configs: previous.configs.filter((c) => c.fieldId !== field.fieldId),
          }
        : previous,
    );
    setUndoFailed(false);
    setRemoved({ field, name, config });
    // The card that held focus is gone: put it on the list, so the next Tab reaches Undo.
    listTop.current?.focus();
  }

  /** Removing failed. The setup may already be deleted, so read both lists again; the live region says why. */
  function handleRemoveFailed() {
    announce(t("auth.account.removeFailed"));
    retry();
  }

  async function undo() {
    if (!removed || undoing) return;
    const { field, name, config } = removed;
    setUndoing(true);
    setUndoFailed(false);
    const r = await saveField({ fieldId: field.fieldId, name: field.name, lat: field.lat, lon: field.lon });
    if (!r.ok) {
      // The bar stays, says so, and can be tried again.
      setUndoing(false);
      setUndoFailed(true);
      return;
    }
    changeFields((fields) => [...fields.filter((f) => f.fieldId !== r.data.fieldId), r.data]);

    let restoredConfig: FieldConfig | null = null;
    if (config) {
      const c = await saveFieldConfig(field.fieldId, { compare: config.compare, plantCrop: config.plantCrop });
      if (!c.ok) {
        // The field is already back, and a second Undo is safe (saving a field twice keeps one row).
        setUndoing(false);
        setUndoFailed(true);
        return;
      }
      restoredConfig = c.data;
    }

    setUndoing(false);
    if (restoredConfig) {
      const restored = restoredConfig;
      setLoaded((previous) =>
        previous?.phase === "ready"
          ? { ...previous, configs: [...previous.configs.filter((c) => c.fieldId !== restored.fieldId), restored] }
          : previous,
      );
    }
    setRemoved(null);
    announce(t("auth.account.undone", { name }));
    listTop.current?.focus();
  }

  function handleDeleted() {
    setLoaded((previous) => (previous?.phase === "ready" ? { phase: "ready", fields: [], configs: [] } : previous));
    setRemoved(null);
  }

  function retry() {
    setLoaded(null);
    setAttempt((n) => n + 1);
  }

  let main;
  if (loaded === null) {
    main = <LoadingState label={t("auth.account.loading")} className="min-h-[320px]" />;
  } else if (loaded.phase === "error") {
    const offline = loaded.reason === "offline" || !online;
    main = (
      <ErrorState
        title={offline ? t("auth.account.offline.title") : t("auth.account.loadFailed")}
        action={
          <button type="button" className={buttonClass("secondary", "sm")} onClick={retry}>
            {t("auth.account.retry")}
          </button>
        }
      >
        {offline ? t("auth.account.offline.body") : null}
      </ErrorState>
    );
  } else {
    main = (
      <div>
        <p ref={listTop} tabIndex={-1} className="text-base font-medium text-loam outline-none">
          {savedCount === 1 ? t("auth.account.count.one") : t("auth.account.count.other", { count: savedCount })}
        </p>

        {/* Always in the page, so a screen reader hears it appear. Its content only shows while the 10 seconds last. */}
        <div role="status" className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-4 sm:px-8">
          {removed ? (
            <div
              ref={undoBar}
              className="on-dark pointer-events-auto flex items-center gap-4 rounded-control bg-teal-deep py-2 pl-5 pr-2 text-small shadow-lift"
            >
              <span>{t("auth.account.removed", { name: removed.name })}</span>
              {undoFailed ? <span role="alert" className="text-wheat">{t("auth.account.undoFailed")}</span> : null}
              <button
                type="button"
                className={buttonClass("inverse", "sm")}
                onClick={undo}
                disabled={undoing}
                aria-busy={undoing}
              >
                {t("auth.account.undo")}
              </button>
            </div>
          ) : null}
        </div>

        {cards.length === 0 ? (
          <EmptyState title={t("auth.account.empty.title")} className="mt-5">
            <p>{t("auth.account.empty.body")}</p>
            <Link href="/#find" className={buttonClass("primary", "md", "mt-4")}>
              {t("auth.account.empty.cta")}
            </Link>
          </EmptyState>
        ) : (
          <ul className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
            {cards.map((item) => (
              <FieldCard
                key={`${item.fieldId}:${item.saved ? "saved" : "setup"}`}
                item={item}
                known={byId.get(item.fieldId)}
                onRenamed={handleRenamed}
                onRemoved={handleRemoved}
                onRemoveFailed={handleRemoveFailed}
              />
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <>
      <p aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement.text}
        {announcement.n % 2 === 0 ? "" : " "}
      </p>
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">{main}</div>
        <AccountPanel email={email} onDeleted={handleDeleted} onAnnounce={announce} onSignedOut={onSignedOut} />
      </div>
    </>
  );
}
