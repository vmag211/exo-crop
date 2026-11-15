// One way to farm the plot, as a card in the three-across row on /honduras: name, a one-line summary,
// the two-year season bars (Choluteca windows), the seven scores, what you gain, what we do not
// know, what to check locally, and a link to the full rotation sheet with the evidence.
// What you grow now is labelled and the options show how each score differs from it. Server-safe.

import Link from "next/link";

import { ScoreRows } from "@/components/honduras/ScoreRows";
import { buttonClass } from "@/components/shared/Button";
import { Chip } from "@/components/shared/Chip";
import { cropKind } from "@/components/shared/crops";
import { Icon } from "@/components/shared/Icon";
import { rotationHref } from "@/components/shared/nav";
import { SeasonBars } from "@/components/shared/SeasonBars";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import { getT } from "@/lib/i18n/server";
import type { Glossary, Strategy } from "@/lib/types";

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
        {hasCoverCrop ? (
          <div className="mt-3 space-y-2">
            <WhatDoesThisMean glossary={glossary} glossaryKey="cover-crop" label={t("honduras.card.coverCrop")} />
            <WhatDoesThisMean glossary={glossary} glossaryKey="nitrogen-fixing" label={t("honduras.card.nitrogen")} />
          </div>
        ) : null}
      </header>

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

      <div className="mt-7 flex flex-col gap-6 border-t border-line pt-6">
        <ListBlock title={t("honduras.card.gain")} items={textList(strategy.benefits)} icon="check" />
        <ListBlock title={t("honduras.card.unknown")} items={textList(strategy.gaps)} icon="info" />
        <ListBlock title={t("honduras.card.check")} items={textList(strategy.checkLocally)} icon="pin" />
      </div>

      <div className="mt-auto pt-7">
        <Link href={rotationHref(fieldId, strategy.id)} className={buttonClass("secondary", "sm", "w-full")}>
          {t("honduras.card.see")}
          <Icon name="arrowRight" size={16} />
        </Link>
      </div>
    </article>
  );
}
