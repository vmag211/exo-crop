"use client";

// One card on My fields: the field's name and place, its saved Compare setup and planting crop, and the
// ways to open it. A saved field can be renamed and removed here, in place, with no browser dialog.
// A setup whose field is not saved gets a small label and no rename or remove.

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

import {
  cardPlace,
  cardRegion,
  cardTitle,
  compareLines,
  plantCropLabel,
  type CardItem,
  type KnownField,
} from "@/components/auth/account/describe";
import { DANGER_CLASS, QUIET_CLASS } from "@/components/auth/account/styles";
import { buttonClass } from "@/components/shared/Button";
import { Card } from "@/components/shared/Card";
import { Chip } from "@/components/shared/Chip";
import { fieldHref } from "@/components/shared/nav";
import { useLocale, useT } from "@/lib/i18n/client";
import { removeField, renameField, type FieldConfig, type SavedField } from "@/lib/saved";

type Mode = "view" | "rename" | "remove";
type Failure = "rename" | "remove" | null;

const NAME_MAX = 80;

export function FieldCard({
  item,
  known,
  onRenamed,
  onRemoved,
  onRemoveFailed,
}: {
  item: CardItem;
  known: KnownField | undefined;
  /** The saved field after a rename (the row the data layer returned). */
  onRenamed: (field: SavedField) => void;
  /** The saved field that was removed, the name the grower saw on its card, and its setup (for the Undo bar). */
  onRemoved: (field: SavedField, name: string, config: FieldConfig | null) => void;
  /** Removing failed. The setup may already be gone, so the page reloads its lists to show what is really saved. */
  onRemoveFailed?: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const ids = useId();
  const titleId = `${ids}-title`;
  const confirmId = `${ids}-confirm`;
  const inputId = `${ids}-name`;

  const [mode, setMode] = useState<Mode>("view");
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const renameButton = useRef<HTMLButtonElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef<"rename" | "remove" | null>(null);

  const saved = item.saved;
  const title = cardTitle(item, known, t);
  const place = cardPlace(item, known, t, locale);
  const region = cardRegion(item, known, locale);
  const compare = item.config?.compare ?? null;
  const crop = item.config?.plantCrop ? item.config.plantCrop : null;
  const cropText = plantCropLabel(item.config, locale);

  // Focus follows the step: into the name box, onto "Keep it", and back to the button that opened either one.
  useEffect(() => {
    if (mode === "rename") {
      inputRef.current?.focus();
      inputRef.current?.select();
    } else if (mode === "remove") {
      keepButton.current?.focus();
    } else if (restoreFocus.current) {
      const target = restoreFocus.current === "rename" ? renameButton.current : removeButton.current;
      restoreFocus.current = null;
      target?.focus();
    }
  }, [mode]);

  function back(from: "rename" | "remove") {
    restoreFocus.current = from;
    setFailure(null);
    setMode("view");
  }

  function startRename() {
    setDraft(title);
    setFailure(null);
    setMode("rename");
  }

  const trimmed = draft.trim();
  const canSave = trimmed !== "" && trimmed !== title && !pending;

  async function submitRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!saved || !canSave) return;
    setPending(true);
    setFailure(null);
    const r = await renameField(saved.fieldId, trimmed);
    setPending(false);
    if (!r.ok) {
      setFailure("rename");
      return;
    }
    restoreFocus.current = "rename";
    setMode("view");
    onRenamed(r.data);
  }

  async function confirmRemove() {
    if (!saved) return;
    setPending(true);
    setFailure(null);
    const r = await removeField(saved.fieldId);
    setPending(false);
    if (!r.ok) {
      setFailure("remove");
      onRemoveFailed?.();
      return;
    }
    setMode("view");
    onRemoved(saved, title, item.config);
  }

  // Escape closes whichever step is open, as Cancel and "Keep it" do.
  function escapeRename(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "Escape" || pending) return;
    event.stopPropagation();
    back("rename");
  }

  function escapeRemove(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "Escape" || pending) return;
    event.stopPropagation();
    back("remove");
  }

  return (
    <li className="flex">
      <Card padded={false} className="flex w-full flex-col p-5 sm:p-6">
        {saved === null ? (
          <div className="mb-3">
            <Chip tone="wheat" size="sm">
              {t("auth.account.card.setupOnly")}
            </Chip>
          </div>
        ) : null}

        {/* The heading is always here (hidden while renaming), so the buttons and links can name the card. */}
        <h2 id={titleId} className={mode === "rename" ? "sr-only" : "break-words text-h3"}>
          {title}
        </h2>

        {mode === "rename" ? (
          <form onSubmit={submitRename} onKeyDown={escapeRename} noValidate>
            <label htmlFor={inputId} className="block text-caption font-medium text-muted">
              {t("auth.account.renameLabel")}
            </label>
            <input
              ref={inputRef}
              id={inputId}
              type="text"
              value={draft}
              maxLength={NAME_MAX}
              autoComplete="off"
              onChange={(event) => setDraft(event.target.value)}
              className="mt-1 h-11 w-full rounded-control border border-field-edge bg-paper px-3 text-base text-loam"
            />
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="submit"
                className={buttonClass("primary", "sm")}
                disabled={!canSave}
                aria-busy={pending}
              >
                {t("auth.account.renameSave")}
              </button>
              <button type="button" className={buttonClass("secondary", "sm")} onClick={() => back("rename")} disabled={pending}>
                {t("auth.account.renameCancel")}
              </button>
            </div>
            {failure === "rename" ? (
              <p role="alert" className="mt-2 text-small text-clay">
                {t("auth.account.renameFailed")}
              </p>
            ) : null}
          </form>
        ) : null}

        <p className="mt-1.5 text-small text-loam-2">{region ? `${place} · ${region}` : place}</p>

        <section aria-labelledby={`${ids}-compare`} className="mt-5 border-t border-line pt-4">
          <h3 id={`${ids}-compare`} className="text-small font-semibold text-loam">
            {t("auth.account.card.compareTitle")}
          </h3>
          {compare ? (
            <ul className="mt-1.5 space-y-1 text-small text-loam-2">
              {compareLines(compare, t, locale).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5 text-small text-muted">{t("auth.account.card.compareNone")}</p>
          )}
        </section>

        <section aria-labelledby={`${ids}-plant`} className="mt-4 border-t border-line pt-4">
          <h3 id={`${ids}-plant`} className="text-small font-semibold text-loam">
            {t("auth.account.card.plantTitle")}
          </h3>
          <p className={`mt-1.5 text-small ${cropText ? "text-loam-2" : "text-muted"}`}>
            {cropText ?? t("auth.account.card.plantNone")}
          </p>
        </section>

        <div className="mt-5 flex flex-wrap gap-2">
          <Link href={fieldHref(item.fieldId)} className={buttonClass("primary", "sm")} aria-describedby={titleId}>
            {t("auth.account.card.open")}
          </Link>
          {compare ? (
            <Link
              href={fieldHref(item.fieldId, { view: "compare", scenario: compare.scenario })}
              className={buttonClass("secondary", "sm")}
              aria-describedby={titleId}
            >
              {t("auth.account.card.openCompare")}
            </Link>
          ) : null}
          {crop ? (
            <Link
              href={fieldHref(item.fieldId, { view: "plant", crop })}
              className={buttonClass("secondary", "sm")}
              aria-describedby={titleId}
            >
              {t("auth.account.card.openPlant")}
            </Link>
          ) : null}
        </div>

        {saved && mode === "view" ? (
          <div className="mt-4 flex items-center gap-1 border-t border-line pt-3">
            <button
              ref={renameButton}
              type="button"
              className={`${QUIET_CLASS} text-teal`}
              onClick={startRename}
              aria-describedby={titleId}
            >
              {t("auth.account.rename")}
            </button>
            <button
              ref={removeButton}
              type="button"
              className={`${QUIET_CLASS} text-clay`}
              onClick={() => {
                setFailure(null);
                setMode("remove");
              }}
              aria-describedby={titleId}
            >
              {t("auth.account.remove")}
            </button>
          </div>
        ) : null}

        {saved && mode === "remove" ? (
          <div
            role="group"
            aria-labelledby={confirmId}
            onKeyDown={escapeRemove}
            className="mt-4 rounded-control border border-clay/40 p-3"
          >
            <p id={confirmId} className="text-small font-medium text-loam">
              {t("auth.account.removeConfirm", { name: title })}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={DANGER_CLASS} onClick={confirmRemove} disabled={pending} aria-busy={pending}>
                {t("auth.account.removeYes")}
              </button>
              <button
                ref={keepButton}
                type="button"
                className={buttonClass("secondary", "sm")}
                onClick={() => back("remove")}
                disabled={pending}
              >
                {t("auth.account.removeNo")}
              </button>
            </div>
            {failure === "remove" ? (
              <p role="alert" className="mt-2 text-small text-clay">
                {t("auth.account.removeFailed")}
              </p>
            ) : null}
          </div>
        ) : null}
      </Card>
    </li>
  );
}
