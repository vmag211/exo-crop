"use client";

// Map and what-ifs: the named scenario picker (docs/fable-build-prompt.md section 5.8).
//
// The five named what-ifs from components/shared/scenarios.ts as one radio group: no continuous
// dial. Choosing one sets ?scenario=<key> on the current URL (router.replace, other params and the
// scroll position kept); "Today" removes the param. `activeKey` is the source of truth for what is
// selected: the picker only shows a new choice at once while the URL catches up, then follows
// `activeKey` again.
//
// It draws no card surface of its own, so it sits equally well on the cream page or inside a Card.
// Built for a 300 to 340 px wide side panel; nothing breaks down to about 250 px.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useOptimistic, useTransition } from "react";

import { buttonClass } from "@/components/shared/Button";
import { Icon } from "@/components/shared/Icon";
import { fieldHref } from "@/components/shared/nav";
import {
  isBaseline,
  SCENARIO_TEMP_UNIT,
  scenarioFromParam,
  SCENARIOS,
  scenarioText,
  type ScenarioDef,
} from "@/components/shared/scenarios";
import { useLocale, useT } from "@/lib/i18n/client";

export type ScenarioPickerProps = {
  fieldId: string;
  /** The `?scenario=` value now in the URL. Anything unknown counts as today. */
  activeKey: string;
  /** Extra classes for the outer element (spacing in the parent's panel). */
  className?: string;
};

const NBSP = " ";

/** Keeps a figure and its unit on one line ("+2 °F", "-10 %"). Only the kind of space changes. */
function keepUnits(text: string): string {
  return text.replace(/ (?=[°%])/g, NBSP);
}

// A figure with its unit as keepUnits leaves it ("+2 °F", "-10 %"). The capture group makes
// String.split keep the figures, so they land at the odd indexes. Brackets, commas and words stay out.
const FIGURE = /([+-]?\d+(?:\.\d+)? (?:°[FC]|%))/;

/** A scenario name with each figure and its unit in the mono face, like the meaning line below. */
function NameWithFigures({ text }: { text: string }) {
  return (
    <>
      {keepUnits(text)
        .split(FIGURE)
        .map((part, i) =>
          i % 2 === 1 ? (
            <span key={i} className="figure">
              {part}
            </span>
          ) : (
            part
          ),
        )}
    </>
  );
}

/**
 * One plain line built only from the scenario's two numbers: summer warming (in the unit the
 * scenario names already use), then the percent change in summer rain.
 */
function Meaning({ scenario }: { scenario: ScenarioDef }) {
  const t = useT();
  const { warming, rainPct } = scenario;
  if (warming === 0 && rainPct === 0) return <>{t("map.what.asNow")}</>;
  return (
    <>
      {warming === 0 ? (
        t("map.what.sameHeat")
      ) : (
        <>
          <span className="figure">
            {Math.abs(warming)}
            {NBSP}
            {SCENARIO_TEMP_UNIT}
          </span>{" "}
          {warming > 0 ? t("map.what.warmer") : t("map.what.cooler")}
        </>
      )}
      {", "}
      {rainPct === 0 ? (
        t("map.what.sameRain")
      ) : (
        <>
          <span className="figure">
            {Math.abs(rainPct)}
            {NBSP}%
          </span>{" "}
          {rainPct < 0 ? t("map.what.lessRain") : t("map.what.moreRain")}
        </>
      )}
      .
    </>
  );
}

// One ruled list, not five boxes. The rows sit inside a 1 px border, so the first and last row
// take the inner radius (control radius minus the border) and the inset focus ring follows it.
const ROW =
  "relative flex cursor-pointer items-start gap-3 border-t border-line px-3.5 py-3 first:border-t-0 " +
  "first:rounded-t-[calc(var(--radius-control)-1px)] last:rounded-b-[calc(var(--radius-control)-1px)] " +
  "transition-[background-color,box-shadow] duration-150 " +
  "has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-teal";
const ROW_SELECTED = "bg-teal-soft shadow-[inset_3px_0_0_var(--color-teal)]";
const ROW_IDLE = "hover:bg-teal-soft/50";

export function ScenarioPicker({ fieldId, activeKey, className = "" }: ScenarioPickerProps) {
  const router = useRouter();
  const uid = useId();
  const t = useT();
  const locale = useLocale();
  const headingId = `${uid}-heading`;
  const noteId = `${uid}-note`;

  const activeScenarioKey = scenarioFromParam(activeKey).key;
  const [isPending, startTransition] = useTransition();
  // Shows the choice straight away during the URL update, then returns to activeScenarioKey.
  const [shownKey, showKey] = useOptimistic(activeScenarioKey);

  function choose(scenario: ScenarioDef) {
    if (scenario.key === shownKey) return;
    // The URL is only needed here, so it is read in the handler (not with useSearchParams during
    // render). Every other param (view, crop, q) is kept as it is.
    const params = new URLSearchParams(window.location.search);
    if (isBaseline(scenario)) params.delete("scenario");
    else params.set("scenario", scenario.key);
    const query = params.toString();
    const href = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
    startTransition(() => {
      showKey(scenario.key);
      router.replace(href, { scroll: false });
    });
  }

  return (
    <section className={className}>
      <h3 id={headingId} className="text-h4">
        {t("map.what.heading")}
      </h3>

      <div
        role="radiogroup"
        aria-labelledby={headingId}
        aria-describedby={noteId}
        aria-busy={isPending || undefined}
        className="mt-3.5 rounded-control border border-line bg-paper"
      >
        {SCENARIOS.map((scenario) => {
          const selected = scenario.key === shownKey;
          const nameId = `${uid}-${scenario.key}-name`;
          const meaningId = `${uid}-${scenario.key}-meaning`;
          return (
            <label key={scenario.key} className={`${ROW} ${selected ? ROW_SELECTED : ROW_IDLE}`}>
              <input
                type="radio"
                name={`${uid}-scenario`}
                value={scenario.key}
                checked={selected}
                onChange={() => choose(scenario)}
                aria-labelledby={nameId}
                aria-describedby={meaningId}
                className="sr-only"
              />
              {/* Drawn with borders, not fills, so the mark survives forced-colours mode. */}
              <span
                aria-hidden="true"
                className={`mt-px grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] bg-paper transition-[border-color] duration-150 ${
                  selected ? "border-teal" : "border-muted"
                }`}
              >
                <span
                  className={`rounded-full border-[5px] border-teal transition-[scale,opacity] duration-150 ease-out motion-reduce:transition-none ${
                    selected ? "scale-100 opacity-100" : "scale-50 opacity-0"
                  }`}
                />
              </span>
              <span className="min-w-0 flex-1">
                <span id={nameId} className="block text-base font-medium leading-snug text-loam">
                  <NameWithFigures text={scenarioText(scenario, locale).name} />
                </span>
                <span id={meaningId} className="mt-0.5 block text-[14px] leading-snug text-loam-2">
                  <Meaning scenario={scenario} />
                </span>
              </span>
            </label>
          );
        })}
      </div>

      {/* The label may wrap in a narrow panel, so the height is let go (h-auto!) above a 40 px floor. */}
      <Link
        href={fieldHref(fieldId, { view: "compare", scenario: shownKey })}
        className={buttonClass("secondary", "sm", "mt-4 h-auto! min-h-10 w-full py-2 text-center leading-snug")}
      >
        {t("map.compare")}
        <Icon name="arrowRight" size={16} />
      </Link>

      <p id={noteId} className="mt-3 flex items-start gap-2 text-[13px] leading-snug text-muted">
        <Icon name="info" size={16} className="mt-px" />
        <span>
          {t("map.what.note")}
        </span>
      </p>
    </section>
  );
}
