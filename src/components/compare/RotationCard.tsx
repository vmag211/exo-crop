"use client";

// One ranked rotation as a wide card: name, fit and why (left), two-year season bars (middle),
// seven score bars (right), then the actions and the "Add to compare" pick along the bottom.

import Link from "next/link";
import type { Ref } from "react";

import { buttonClass } from "@/components/shared/Button";
import { scoreWord } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import { fieldHref, rotationHref } from "@/components/shared/nav";
import type { DrySpellRisk } from "@/components/shared/riskStrip";
import { SeasonBars } from "@/components/shared/SeasonBars";
import { layoutSeasons, type Region } from "@/components/shared/seasons";
import { BaselineBlock } from "@/components/compare/BaselineBlock";
import { countOf, type RotationBaseline } from "@/components/compare/baseline";
import { RotationName } from "@/components/shared/RotationName";
import { ScoreBars } from "@/components/compare/ScoreBars";
import type { RankedStrategy } from "@/lib/ranking";
import type { ScoreKey } from "@/lib/types";

export type RotationCardProps = {
  strategy: RankedStrategy;
  fieldId: string;
  region: Region;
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
  cardRef?: Ref<HTMLLIElement>;
};

export function RotationCard({
  strategy: s,
  fieldId,
  region,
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
  cardRef,
}: RotationCardProps) {
  const penalties = s.adjustments.filter((a) => a.points < 0);
  const bonuses = s.adjustments.filter((a) => a.points > 0);
  const faded = penalties.length > 0;
  const layout = layoutSeasons(s.sequence, region, 24);
  const plantCrop = s.sequence.find((c) => c.trim().toLowerCase() === plantingCrop.trim().toLowerCase());
  const question = s.isCurrent
    ? `Why does ${s.name} score the way it does on my field?`
    : `What would change on my field if I switched to ${s.name}?`;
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
      ? `${countOf(s.evidence.length, "sourced fact", "sourced facts")}, ${countOf(s.gaps.length, "unknown", "unknowns")}, ${countOf(s.checkLocally.length, "thing to check", "things to check")}.`
      : null;

  return (
    <li
      ref={cardRef}
      aria-labelledby={titleId}
      className={`relative list-none rounded-card border transition-[background-color,border-color,box-shadow] duration-200 ${
        picked
          ? "border-field-green bg-paper shadow-lift"
          : faded
            ? "border-dashed border-line bg-paper/70 shadow-none"
            : s.isBestFit
              ? "border-sage bg-paper shadow-lift"
              : "border-line bg-paper shadow-card"
      }`}
    >
      {s.isBestFit && !faded ? (
        <span aria-hidden="true" className="absolute inset-y-6 left-0 w-[3px] rounded-r-full bg-field-green" />
      ) : null}

      <div className="grid grid-cols-[minmax(0,208px)_minmax(0,1fr)_minmax(0,272px)] gap-x-6 px-7 pb-5 pt-6">
        {/* Left: who, how well, why */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="figure inline-flex h-6 min-w-6 items-center justify-center rounded-full border border-line px-1.5 text-[13px] text-loam-2">
              <span className="sr-only">Rank </span>
              {s.rank}
            </span>
            {s.isBestFit ? (
              <span className="inline-flex h-6 items-center rounded-full bg-field-green px-2.5 text-[13px] font-medium text-paper">
                Best fit for you
              </span>
            ) : null}
            {s.isCurrent ? (
              <span className="inline-flex h-6 items-center gap-1 rounded-full bg-sage-soft px-2.5 text-[13px] font-medium text-loam">
                <Icon name="field" size={16} />
                What you grow now
              </span>
            ) : null}
          </div>

          <h3 id={titleId} className="mt-3 font-display text-[18px] font-semibold leading-snug tracking-[-0.01em] text-loam">
            <RotationName name={s.name} />
          </h3>

          <p className="mt-3 flex items-baseline gap-1.5">
            <span className={`figure text-[40px] font-medium leading-none tracking-[-0.02em] ${faded ? "text-loam-2" : "text-loam"}`}>
              {s.fit}
            </span>
            <span className="figure text-[15px] text-muted">/ 100 fit</span>
            <span className="ml-1 text-[14px] text-loam-2">· {scoreWord(s.fit)}</span>
          </p>

          <p className="mt-3 text-[15px] leading-normal text-loam-2">{why}</p>
        </div>

        {/* Middle: the two-year season bars */}
        <div className="min-w-0">
          <SeasonBars sequence={s.sequence} region={region} size="md" risk={risk ?? undefined} />
          <p className="mt-3 flex items-start gap-2 text-[14px] leading-snug text-loam-2">
            <span aria-hidden="true" className="fill-bare-hatch mt-0.5 size-3.5 shrink-0 rounded-[4px] border border-line" />
            <span>
              About <span className="figure font-medium text-loam">{bare}</span> {bare === 1 ? "month" : "months"} of
              bare soil a year, from typical planting windows
              {longCycle
                ? `, averaged over the full ${layout.cycleMonths / 12}-year rotation; the bar shows the first 2 years`
                : ""}
              {s.isCurrent ? (
                satelliteBare !== null ? (
                  <>
                    ; satellites measured <span className="figure font-medium text-loam">{satelliteBare}</span>{" "}
                    {satelliteBare === 1 ? "month" : "months"} bare on your field (see{" "}
                    <Link href={fieldHref(fieldId, { view: "story", scenario })} className="font-medium">
                      Field story
                    </Link>
                    )
                  </>
                ) : null
              ) : (
                "; an estimate, not measured"
              )}
              .
            </span>
          </p>
          {!s.isCurrent && baseline ? (
            <BaselineBlock scores={s.effectiveScores} baseline={baseline} bareMonths={placed ? bare : null} />
          ) : null}
          {counts ? (
            <p className="mt-3 text-[13px] leading-snug text-muted">
              {counts}{" "}
              <Link
                href={rotationHref(fieldId, s.id, scenario)}
                aria-label={`See why: sourced facts and unknowns for ${s.name}`}
                className="font-medium"
              >
                See why
              </Link>
              .
            </p>
          ) : null}
        </div>

        {/* Right: the seven scores */}
        <div className="min-w-0">
          <p className="mb-2 text-[13px] text-muted">Scores out of 100. Higher is better.</p>
          <ScoreBars
            scores={s.effectiveScores}
            today={showScenarioChange ? s.scores : null}
            focus={focus}
            faded={faded}
            scenarioActive={scenario !== null}
          />
        </div>
      </div>

      {reason || penalties.length > 0 || bonuses.length > 0 ? (
        <div className="flex flex-wrap gap-2 px-7 pb-4">
          {reason ? (
            <p className="inline-flex items-start gap-2 rounded-lg bg-sage-soft px-3 py-1.5 text-[14px] text-loam">
              <Icon name="compare" size={16} className="mt-0.5 shrink-0 text-field-green" />
              <RotationName name={reason} />
            </p>
          ) : null}
          {penalties.map((p) => (
            <p key={p.reason} className="inline-flex items-start gap-2 rounded-lg border border-clay/40 bg-paper px-3 py-1.5 text-[14px] text-loam">
              <Icon name="alert" size={16} className="mt-0.5 shrink-0 text-clay" />
              <span>
                {p.reason}
                <span className="figure ml-1.5 text-clay">{p.points} points</span>
              </span>
            </p>
          ))}
          {bonuses.map((p) => (
            <p key={p.reason} className="inline-flex items-start gap-2 rounded-lg border border-line px-3 py-1.5 text-[14px] text-loam">
              <Icon name="check" size={16} className="mt-0.5 shrink-0 text-field-green" />
              <span>
                {p.reason}
                <span className="figure ml-1.5 text-field-green">+{p.points} points</span>
              </span>
            </p>
          ))}
        </div>
      ) : null}

      <div className="flex items-center gap-3 border-t border-line px-7 py-3.5">
        <label
          className={`mr-auto inline-flex items-center gap-2.5 text-[15px] ${pickDisabled ? "cursor-not-allowed text-muted" : "cursor-pointer text-loam"}`}
        >
          <input
            type="checkbox"
            checked={picked}
            disabled={pickDisabled}
            onChange={onPick}
            aria-label={`Add to compare: ${s.name}${pickDisabled ? " (two already picked)" : ""}`}
            className="size-[18px] cursor-pointer accent-field-green disabled:cursor-not-allowed"
          />
          Add to compare
          {pickDisabled ? <span className="text-[13px]">(two already picked)</span> : null}
        </label>
        <Link
          href={fieldHref(fieldId, { view: "ask", scenario, q: question })}
          aria-label={`Ask about this: ${s.name}`}
          className={buttonClass("secondary", "sm")}
        >
          <Icon name="chat" size={16} />
          Ask about this
        </Link>
        <Link
          href={fieldHref(fieldId, { view: "plant", scenario, ...(plantCrop ? { crop: plantCrop } : {}) })}
          aria-label={`Plan the planting: ${s.name}`}
          className={buttonClass("secondary", "sm")}
        >
          <Icon name="calendar" size={16} />
          Plan the planting
        </Link>
        <Link
          href={rotationHref(fieldId, s.id, scenario)}
          aria-label={`See why: ${s.name}`}
          className={buttonClass("primary", "sm")}
        >
          See why
          <Icon name="arrowRight" size={16} />
        </Link>
      </div>
    </li>
  );
}
