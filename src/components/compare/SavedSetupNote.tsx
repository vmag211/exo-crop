"use client";

// A quiet strip above the priorities, shown once after a signed-in grower's saved setup has been loaded
// into Compare for a field they had not touched this visit. It says whose setup this is and offers a
// way back to the balanced start. The parent owns the state and decides when it goes away. It is not a
// live region itself (it would be announced inconsistently when it mounts); the parent keeps one
// always-mounted live region that reads the same words.

import { Button } from "@/components/shared/Button";
import { Icon } from "@/components/shared/Icon";
import { useT } from "@/lib/i18n/client";

export function SavedSetupNote({
  scenarioSet,
  onBackToDefaults,
  onDismiss,
}: {
  /** True when the saved climate was applied too; the note then names the climate, otherwise it does not. */
  scenarioSet: boolean;
  /** Put the priorities, limits and climate back to the balanced start. */
  onBackToDefaults: () => void;
  /** Hide the note and keep the setup as it is. */
  onDismiss: () => void;
}) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-line bg-paper px-4 py-3 text-small"
    >
      <p className="min-w-0 flex-1 basis-[18rem]">
        <span className="font-semibold text-loam">{t("saved.compare.restored")}</span>{" "}
        <span className="text-loam-2">{t(scenarioSet ? "saved.compare.restoredBody" : "saved.compare.restoredBodyNoClimate")}</span>
      </p>
      <Button variant="secondary" size="sm" onClick={onBackToDefaults} className="shrink-0">
        <Icon name="reset" size={16} />
        {t("saved.compare.backToDefaults")}
      </Button>
      {/* "Close" is the word the priorities panel already uses; there is no shared one in common.ts. */}
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t("compare.panel.close")}
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-loam-2 transition-colors duration-150 hover:bg-teal-soft hover:text-loam pointer-coarse:size-11"
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}
