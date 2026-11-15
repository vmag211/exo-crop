// One way to farm the plot, as a card in the three-across row on /honduras: name, a one-line summary,
// the two-year season bars (Choluteca windows), the seven scores, what you gain, what we do not
// know, what to check locally, and a link to the full rotation sheet with the evidence.
// What you grow now is labelled and shown in full. Each option shows a simplified verdict (the scores it
// raises and lowers against what you grow now) and keeps the rest in a dropdown. Server-safe.

import Link from "next/link";
import type { ReactNode } from "react";

import { SCORE_ROWS, ScoreRows } from "@/components/honduras/ScoreRows";
import { buttonClass } from "@/components/shared/Button";
import { Chip } from "@/components/shared/Chip";
import { cropKind } from "@/components/shared/crops";
import { Icon } from "@/components/shared/Icon";
import { rotationHref } from "@/components/shared/nav";
import { SeasonBars } from "@/components/shared/SeasonBars";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import { getT } from "@/lib/i18n/server";
import type { Glossary, ScoreKey, Strategy } from "@/lib/types";

function textList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim() !== "") : [];
}

function Bullets({ items, icon }: { items: string[]; icon: "check" | "info" | "pin" }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2.5 text-small text-loam">
          <Icon name={icon} size={16} className="mt-[3px] text-teal" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function ListBlock({ title, items, icon }: { title: string; items: string[]; icon: "check" | "info" | "pin" }) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="eyebrow mb-2.5">{title}</p>
      <Bullets items={items} icon={icon} />
    </div>
  );
}

const valid = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/** The rows where this option differs from what you grow now, biggest change first. */
function changes(strategy: Strategy, current: Strategy): { key: ScoreKey; delta: number }[] {
  return SCORE_ROWS.flatMap(({ key }) => {
    const a = strategy.scores?.[key];
    const b = current.scores?.[key];
    return valid(a) && valid(b) && Math.round(a) !== Math.round(b) ? [{ key, delta: Math.round(a) - Math.round(b) }] : [];
  }).sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
}

/** The simplified view of an option: up to three scores it improves and three it lowers, as pills. */
async function Verdict({ strategy, current }: { strategy: Strategy; current: Strategy }) {
  const t = await getT();
  const all = changes(strategy, current);
  const better = all.filter((c) => c.delta > 0).slice(0, 3);
  const worse = all.filter((c) => c.delta < 0).slice(0, 3);
  const label = (key: ScoreKey) => t(SCORE_ROWS.find((r) => r.key === key)!.label);
  if (better.length === 0 && worse.length === 0) {
    return <p className="mt-5 text-small text-loam-2">{t("honduras.card.simple.same")}</p>;
  }
  const group = (title: string, items: typeof all, tone: string) =>
    items.length > 0 ? (
      <div>
        <p className="text-caption text-muted">{title}</p>
        <ul className="m-0 mt-1.5 flex list-none flex-wrap gap-1.5 p-0">
          {items.map(({ key, delta }) => (
            <li key={key} className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium ${tone}`}>
              {label(key)}
              <span className="figure">
                {delta > 0 ? "+" : "−"}
                {Math.abs(delta)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    ) : null;
  return (
    <div className="mt-5 flex flex-col gap-3 rounded-control bg-cream/60 p-4">
      {group(t("honduras.card.simple.better"), better, "bg-teal-soft text-teal")}
      {group(t("honduras.card.simple.worse"), worse, "bg-clay/10 text-clay")}
    </div>
  );
}

export async function StrategyCard({
  fieldId,
  strategy,
  current,
  glossary,
}: {
  fieldId: string;
  strategy: Strategy;
  /** The strategy marked isCurrent, for comparison; undefined when this card is that strategy. */
  current?: Strategy;
  /** For "What is a cover crop?" on strategies that include one. */
  glossary: Glossary;
}) {
  const t = await getT();
  const headingId = `strategy-${strategy.id}`;
  const sequence = Array.isArray(strategy.sequence) ? strategy.sequence : [];
  const hasCoverCrop = sequence.some((crop) => cropKind(crop) === "cover");

  return (
    <article
      aria-labelledby={headingId}
      className={`flex flex-col rounded-card border bg-paper p-6 shadow-card ${
        strategy.isCurrent ? "border-teal" : "border-line"
      }`}
    >
      <header>
        {strategy.isCurrent ? (
          <Chip tone="teal" icon="leaf">
            {t("honduras.card.current")}
          </Chip>
        ) : (
          <Chip tone="outline">{t("honduras.card.option")}</Chip>
        )}
        <h3 id={headingId} className="mt-4 text-h3">
          {strategy.name}
        </h3>
        {strategy.summary ? <p className="mt-2 text-body text-loam-2">{strategy.summary}</p> : null}
        {!current && hasCoverCrop ? (
          <div className="mt-3 space-y-2">
            <WhatDoesThisMean glossary={glossary} glossaryKey="cover-crop" label={t("honduras.card.coverCrop")} />
            <WhatDoesThisMean glossary={glossary} glossaryKey="nitrogen-fixing" label={t("honduras.card.nitrogen")} />
          </div>
        ) : null}
      </header>

      {current ? <Verdict strategy={strategy} current={current} /> : null}

      <Details open={!current} label={t("honduras.card.more")} less={t("honduras.card.less")}>
      {current && hasCoverCrop ? (
        <div className="mt-5 space-y-2">
          <WhatDoesThisMean glossary={glossary} glossaryKey="cover-crop" label={t("honduras.card.coverCrop")} />
          <WhatDoesThisMean glossary={glossary} glossaryKey="nitrogen-fixing" label={t("honduras.card.nitrogen")} />
        </div>
      ) : null}
      <div className="mt-6">
        <p className="eyebrow mb-2.5">{t("honduras.card.twoYears")}</p>
        <SeasonBars sequence={sequence} region="choluteca" size="md" />
        <p className="mt-1 text-caption text-muted">{t("honduras.card.windows")}</p>
      </div>

      <div className="mt-7">
        <p className="eyebrow">{t("honduras.card.scores")}</p>
        <p className="mb-4 mt-1.5 text-caption text-muted">
          {t("honduras.card.scoresNote")}
          {current ? ` ${t("honduras.card.baseline", { name: current.name })}` : ""}
        </p>
        <ScoreRows scores={strategy.scores} baseline={current?.scores} baselineName={current?.name} />
      </div>

      {/* On what you grow now these lists are the only dropdown; on an option they are already inside one. */}
      <Details open={!!current} label={t("honduras.card.moreLists")} less={t("honduras.card.less")}>
      <div className="mt-7 flex flex-col gap-6 border-t border-line pt-6">
        <ListBlock title={t("honduras.card.gain")} items={textList(strategy.benefits)} icon="check" />
        <ListBlock title={t("honduras.card.unknown")} items={textList(strategy.gaps)} icon="info" />
        <ListBlock title={t("honduras.card.check")} items={textList(strategy.checkLocally)} icon="pin" />
      </div>
      </Details>
      </Details>

      <div className="mt-auto pt-7">
        <Link href={rotationHref(fieldId, strategy.id)} className={buttonClass("secondary", "sm", "w-full")}>
          {t("honduras.card.see")}
          <Icon name="arrowRight" size={16} />
        </Link>
      </div>
    </article>
  );
}

/**
 * The full card body. On what you grow now it is always shown (open, no toggle); on an option it is a
 * native <details> dropdown under the simplified verdict, so it works without scripting.
 */
function Details({ open, label, less, children }: { open: boolean; label: string; less: string; children: ReactNode }) {
  if (open) return <>{children}</>;
  return (
    <details className="group/more mt-4">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-control border border-line px-4 text-small font-medium text-teal hover:border-teal [&::-webkit-details-marker]:hidden">
        <span className="group-open/more:hidden">{label}</span>
        <span className="hidden group-open/more:inline">{less}</span>
        <Icon name="chevronDown" size={20} className="shrink-0 transition-transform duration-150 group-open/more:rotate-180 motion-reduce:transition-none" />
      </summary>
      {children}
    </details>
  );
}
