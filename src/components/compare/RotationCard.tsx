"use client";

// One ranked rotation as a wide card. A header row first: the rank (mono), the name, a "Your current
// rotation" chip and the fit out of 100. The top recommendation's header is a teal-deep band with white
// text. Below it, the one-sentence why, then the two-year season bars (left) beside the seven score bars
// (right), the actions and the "Add to compare" pick along the bottom, and "See why" to the sheet.

import Link from "next/link";
import type { Ref } from "react";

import { buttonClass } from "@/components/shared/Button";
import { Chip } from "@/components/shared/Chip";
import { scoreWord } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import { fieldHref, rotationHref } from "@/components/shared/nav";
import type { DrySpellRisk } from "@/components/shared/riskStrip";
import { SeasonBars } from "@/components/shared/SeasonBars";
import { layoutSeasons, type Region } from "@/components/shared/seasons";
import { BaselineBlock } from "@/components/compare/BaselineBlock";
import { countText, type RotationBaseline } from "@/components/compare/baseline";
import { adjustmentReason } from "@/components/compare/compareState";
import { fillNodes } from "@/components/compare/richText";
import { RotationName } from "@/components/shared/RotationName";
import { ScoreBars } from "@/components/compare/ScoreBars";
import { useLocale, useT } from "@/lib/i18n/client";
import { intlTag } from "@/lib/i18n/locales";
import type { RankedStrategy } from "@/lib/ranking";
import type { ScoreKey } from "@/lib/types";

export type RotationCardProps = {
  strategy: RankedStrategy;
  fieldId: string;
  region: Region;
  /** Calendar shift for this place (fieldInfo(field).seasonShift). */
  seasonShift?: number;
  /** Active scenario key (null for today), carried on every link. */
  scenario: string | null;
  /** The crop the planting view covers, matched against this sequence. */
  plantingCrop: string;
  /** Today's scores shown as a change when a scenario replaced them. */
  showScenarioChange: boolean;
  focus: readonly ScoreKey[];
  /** "What you grow now", for the "Compared with what you grow now" block (and its satellite count). */
  baseline?: RotationBaseline;
  /** Dry-spell months for this field (from its risky-seasons finding), drawn under the season bars. */
  risk?: DrySpellRisk | null;
  reason?: string;
  picked: boolean;
  pickDisabled: boolean;
  onPick: () => void;
  /** False when there is nothing to compare this card with (a field with one scored rotation): no "Add to compare". Default true. */
  canPick?: boolean;
  cardRef?: Ref<HTMLLIElement>;
};

const pad = (n: number) => String(n).padStart(2, "0");

export function RotationCard({
  strategy: s,
  fieldId,
  region,
  seasonShift = 0,
  scenario,
  plantingCrop,
  showScenarioChange,
  focus,
  baseline,
  risk,
  reason,
  picked,
  pickDisabled,
  onPick,
  canPick = true,
  cardRef,
}: RotationCardProps) {
  const t = useT();
  const locale = useLocale();
  const num = (n: number) => n.toLocaleString(intlTag(locale));
  const monthUnit = (n: number) => t(n === 1 ? "compare.unit.month" : "compare.unit.months");
  const penalties = s.adjustments.filter((a) => a.points < 0);
  const bonuses = s.adjustments.filter((a) => a.points > 0);
  // A rotation the grower's limits take points off is drawn quieter, but the top card never is.
  const faded = penalties.length > 0 && !s.isBestFit;
  const band = s.isBestFit;
  const layout = layoutSeasons(s.sequence, region, 24, seasonShift);
  const plantCrop = s.sequence.find((c) => c.trim().toLowerCase() === plantingCrop.trim().toLowerCase());
  const question = s.isCurrent
    ? t("compare.card.question.current", { name: s.name })
    : t("compare.card.question.other", { name: s.name });
  const titleId = `rotation-${s.id}-title`;
  // The short summary is the one "why" sentence; the longer why only fills in when it is missing.
  const why = s.summary || s.why;
  // layout.bareMonthsPerYear averages the full cycle, but the bar shows only the first two years.
  const longCycle = layout.cycleMonths > 24;
  const bare = layout.bareMonthsPerYear;
  const placed = layout.unknown.length === 0;
  const satelliteBare = baseline?.satelliteBare ?? null;
  // The same three counts "See why" opens in full; each is left out when the data has no such list.
  const counts =
    Array.isArray(s.evidence) && Array.isArray(s.gaps) && Array.isArray(s.checkLocally)
      ? `${countText(t, s.evidence.length, "fact")}, ${countText(t, s.gaps.length, "unknown")}, ${countText(t, s.checkLocally.length, "check")}.`
      : null;

  return (
    <li
      ref={cardRef}
      aria-labelledby={titleId}
      className={`relative list-none overflow-hidden rounded-card border transition-[background-color,border-color,box-shadow] duration-200 ${
        picked
          ? "border-teal bg-paper shadow-lift"
          : faded
            ? "border-dashed border-line bg-paper/70 shadow-none"
            : band
              ? "border-teal-deep bg-paper shadow-lift"
              : "border-line bg-paper shadow-card"
      }`}
    >
      {/* Header: rank, name, chips, fit. The top recommendation's is a teal-deep band with white text. */}
      <div
        className={`flex flex-wrap items-center gap-x-3 gap-y-2 px-4 sm:flex-nowrap sm:gap-x-5 sm:px-7 ${
          band ? "on-dark bg-teal-deep py-4 text-paper" : "border-b border-line py-4"
        }`}
      >
        <span className={`figure w-7 shrink-0 text-[15px] font-medium ${band ? "text-on-dark-muted" : "text-muted"}`}>
          <span className="sr-only">{t("compare.card.rank")}</span>
          {pad(s.rank)}
        </span>
        <div className="min-w-0 flex-1 basis-[12rem]">
          {band ? <p className="eyebrow">{t("compare.card.bestBand")}</p> : null}
          <h3 id={titleId} className={`text-h4 ${band ? "mt-0.5 text-paper" : "text-loam"}`}>
            <RotationName name={s.name} />
          </h3>
        </div>
        {s.isCurrent ? (
          <Chip tone="soft" icon="field">
            {t("compare.card.current")}
          </Chip>
        ) : null}
        <p className="flex shrink-0 items-baseline gap-1.5">
          <span
            className={`figure text-[clamp(1.625rem,1.3rem+1.4vw,2.125rem)] font-medium leading-none tracking-[-0.03em] ${
              band ? "text-paper" : faded ? "text-loam-2" : "text-loam"
            }`}
          >
            {s.fit}
          </span>
          <span className={`figure text-[13px] ${band ? "text-on-dark-muted" : "text-muted"}`}>{t("compare.card.fitOf")}</span>
          <span className={`ml-1 text-small ${band ? "text-on-dark-muted" : "text-loam-2"}`}>{scoreWord(s.fit, locale)}</span>
        </p>
      </div>

      <div className="px-4 pb-5 pt-4 sm:px-7">
        <p className="max-w-[66ch] text-[15px] leading-normal text-loam-2">{why}</p>

        <div className="mt-5 grid grid-cols-1 gap-x-10 gap-y-5 md:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
          {/* Left: the two-year season bars */}
          <div className="min-w-0">
            <SeasonBars sequence={s.sequence} region={region} seasonShift={seasonShift} size="md" risk={risk ?? undefined} />
            <p className="mt-3 flex items-start gap-2 text-small leading-snug text-loam-2">
              <span aria-hidden="true" className="fill-bare-hatch mt-0.5 size-3.5 shrink-0 rounded-[4px] border border-loam/20" />
              <span>
                {fillNodes(t("compare.card.bare.lead", { unit: monthUnit(bare) }), {
                  n: <span className="figure font-medium text-loam">{num(bare)}</span>,
                })}
                {longCycle ? t("compare.card.bare.longCycle", { years: layout.cycleMonths / 12 }) : ""}
                {s.isCurrent ? (
                  satelliteBare !== null ? (
                    fillNodes(t("compare.card.bare.satellites", { unit: monthUnit(satelliteBare) }), {
                      n: <span className="figure font-medium text-loam">{num(satelliteBare)}</span>,
                      link: (
                        <Link href={fieldHref(fieldId, { view: "story", scenario })} className="font-medium">
                          {t("compare.card.storyLink")}
                        </Link>
                      ),
                    })
                  ) : null
                ) : (
                  t("compare.card.bare.estimate")
                )}
                .
              </span>
            </p>
            {!s.isCurrent && baseline ? (
              <BaselineBlock scores={s.effectiveScores} baseline={baseline} bareMonths={placed ? bare : null} />
            ) : null}
            {counts ? (
              <p className="mt-3 text-caption text-muted">
                {counts}{" "}
                <Link
                  href={rotationHref(fieldId, s.id, scenario)}
                  aria-label={t("compare.card.seeWhyFactsAria", { name: s.name })}
                  className="font-medium"
                >
                  {t("compare.card.seeWhy")}
                </Link>
                .
              </p>
            ) : null}
          </div>

          {/* Right: the seven scores */}
          <div className="min-w-0 border-l border-line pl-8">
            <p className="mb-3 text-caption text-muted">{t("compare.card.scoresNote")}</p>
            <ScoreBars
              scores={s.effectiveScores}
              today={showScenarioChange ? s.scores : null}
              focus={focus}
              faded={faded}
              scenarioActive={scenario !== null}
            />
          </div>
        </div>
      </div>

      {reason || penalties.length > 0 || bonuses.length > 0 ? (
        <div className="flex flex-wrap gap-2 px-4 pb-4 sm:px-7">
          {reason ? (
            <p className="inline-flex items-start gap-2 rounded-lg bg-teal-soft px-3 py-1.5 text-small text-loam">
              <Icon name="compare" size={16} className="mt-0.5 shrink-0 text-teal" />
              <RotationName name={reason} />
            </p>
          ) : null}
          {penalties.map((p) => (
            <p key={p.reason} className="inline-flex items-start gap-2 rounded-lg border border-clay/40 bg-paper px-3 py-1.5 text-small text-loam">
              <Icon name="alert" size={16} className="mt-0.5 shrink-0 text-clay" />
              <span>
                {adjustmentReason(p.reason, t)}
                <span className="figure ml-1.5 text-clay">{t("compare.card.points", { points: String(p.points) })}</span>
              </span>
            </p>
          ))}
          {bonuses.map((p) => (
            <p key={p.reason} className="inline-flex items-start gap-2 rounded-lg border border-line px-3 py-1.5 text-small text-loam">
              <Icon name="check" size={16} className="mt-0.5 shrink-0 text-teal" />
              <span>
                {adjustmentReason(p.reason, t)}
                <span className="figure ml-1.5 text-teal">{t("compare.card.pointsPlus", { points: String(p.points) })}</span>
              </span>
            </p>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3 border-t border-line bg-cream/50 px-4 py-3 sm:px-7 sm:py-3.5">
        {canPick ? (
          <label
            className={`mr-auto inline-flex min-h-11 items-center gap-2.5 text-[15px] ${pickDisabled ? "cursor-not-allowed text-muted" : "cursor-pointer text-loam"}`}
          >
            <input
              type="checkbox"
              checked={picked}
              disabled={pickDisabled}
              onChange={onPick}
              aria-label={`${t("compare.card.addAria", { name: s.name })}${pickDisabled ? ` ${t("compare.card.twoPicked")}` : ""}`}
              className="size-[18px] cursor-pointer accent-teal disabled:cursor-not-allowed"
            />
            {t("compare.card.add")}
            {pickDisabled ? <span className="text-caption">{t("compare.card.twoPicked")}</span> : null}
          </label>
        ) : (
          <span className="mr-auto" />
        )}
        <Link
          href={fieldHref(fieldId, { view: "ask", scenario, q: question })}
          aria-label={t("compare.card.askAria", { name: s.name })}
          className={buttonClass("secondary", "sm")}
        >
          <Icon name="chat" size={16} />
          {t("compare.card.ask")}
        </Link>
        <Link
          href={fieldHref(fieldId, { view: "plant", scenario, ...(plantCrop ? { crop: plantCrop } : {}) })}
          aria-label={t("compare.card.planAria", { name: s.name })}
          className={buttonClass("secondary", "sm")}
        >
          <Icon name="calendar" size={16} />
          {t("compare.card.plan")}
        </Link>
        <Link
          href={rotationHref(fieldId, s.id, scenario)}
          aria-label={t("compare.card.seeWhyAria", { name: s.name })}
          className={buttonClass("primary", "sm")}
        >
          {t("compare.card.seeWhy")}
          <Icon name="arrowRight" size={16} />
        </Link>
      </div>
    </li>
  );
}
