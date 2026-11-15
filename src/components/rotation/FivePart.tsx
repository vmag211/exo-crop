// The five-part explanation of one rotation, as numbered sections (mono 01 to 05), in this order:
//   01 Why we suggest it          02 The evidence (ruled table: fact, source with years)
//   03 What you gain              04 What we don't know
//   05 Check with your extension agent (clay-tinted box, says calmly that this is advice)
// Server-safe and self-contained: used by the rotation sheet and by /honduras. A part with nothing in
// the data says "Not enough data" and why, instead of disappearing or showing a made-up line (a live
// field's rotation can have empty evidence, benefits, gaps and checks). Every part ends with a small
// caption, and the evidence part with the datasets it draws on. Nothing here changes a value from the
// data: figures in the evidence sentences are only set in mono (see figures.ts).

import { Fragment, type ReactNode } from "react";

import { splitFigures } from "@/components/rotation/figures";
import { Icon } from "@/components/shared/Icon";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { EmptyState } from "@/components/shared/States";
import type { Glossary, Source, Strategy } from "@/lib/types";

export type FivePartProps = {
  strategy: Strategy;
  /** Heading level for the five section titles (default 2). */
  headingLevel?: 2 | 3;
  /** Who to check with; Honduras passes "your local extension technician". */
  expertLabel?: string;
  /** When given, the science terms used in the text get a "What does this mean?" below the table. */
  glossary?: Glossary;
};

type Evidence = Strategy["evidence"][number];

function isEvidence(value: unknown): value is Evidence {
  if (!value || typeof value !== "object") return false;
  const v = value as { text?: unknown; source?: unknown };
  if (typeof v.text !== "string" || !v.text.trim()) return false;
  const s = v.source as Partial<Source> | null | undefined;
  return !!s && typeof s === "object" && typeof s.dataset === "string" && typeof s.provider === "string";
}

function textList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim() !== "") : [];
}

/** "NASA POWER ..." stays as written; "MODIS/Terra ..." gets its provider in front. */
function datasetName(source: Source): string {
  return source.dataset.startsWith(source.provider) ? source.dataset : `${source.provider} ${source.dataset}`;
}

const SAFE_URL = /^https?:\/\//i;

// Science terms that can appear in the text, and the glossary entry that explains each one.
const TERM_RULES: [RegExp, string][] = [
  [/dry[- ]spell/i, "dry-spell"],
  [/root[- ]zone/i, "root-zone"],
  [/below normal|above normal|moisture anomal/i, "soil-moisture-anomaly"],
  [/greenness|NDVI|vegetation index/i, "ndvi"],
  [/evapotranspiration/i, "evapotranspiration"],
  [/frost/i, "frost-risk"],
  [/water balance/i, "water-balance"],
  [/erosion|erodible|erode/i, "erosion-risk"],
  [/cover crop|\brye\b|clover|vetch|triticale|velvet bean|mucuna/i, "cover-crop"],
  [/fix(?:es|ing)? nitrogen|supply \d[\d–-]* lb N|nitrogen credit|free nitrogen/i, "nitrogen-fixing"],
];

function glossaryKeysFor(strategy: Strategy, glossary: Glossary | undefined): string[] {
  if (!glossary) return [];
  const evidence = Array.isArray(strategy.evidence) ? strategy.evidence.filter(isEvidence) : [];
  const haystack = [strategy.name, strategy.why, ...evidence.map((e) => e.text), ...textList(strategy.benefits)].join("\n");
  const keys: string[] = [];
  for (const [re, key] of TERM_RULES) if (glossary[key] && re.test(haystack) && !keys.includes(key)) keys.push(key);
  return keys.slice(0, 4);
}

function FigureText({ text }: { text: string }) {
  return (
    <>
      {splitFigures(text).map((part, i) =>
        part.figure ? (
          <span key={i} className="figure whitespace-nowrap text-[0.93em] font-medium text-loam">
            {part.text}
          </span>
        ) : (
          <Fragment key={i}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}

function SourceCell({ source }: { source: Source }) {
  const name = datasetName(source);
  return (
    <>
      <p className="text-[14.5px] leading-snug text-loam-2">
        {SAFE_URL.test(source.url) ? (
          <a
            href={source.url}
            target="_blank"
            rel="noreferrer"
            className="text-loam-2! underline decoration-sage decoration-1 underline-offset-[3px] transition-colors duration-150 hover:text-teal! hover:decoration-teal"
          >
            {name}
            <Icon name="external" size={16} className="ml-1 inline-block -translate-y-px" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : (
          name
        )}
      </p>
      <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-caption text-muted">
        <span>
          Years <span className="figure text-loam-2">{source.years ?? "not stated"}</span>
        </span>
        {source.resolution ? (
          <span>
            Resolution <span className="figure text-loam-2">{source.resolution}</span>
          </span>
        ) : null}
      </p>
    </>
  );
}

const TH = "py-2 text-left font-mono text-[12px] font-medium uppercase tracking-[0.08em] text-muted";

function EvidenceTable({ id, rows, strategyName }: { id: string; rows: Evidence[]; strategyName: string }) {
  return (
    <div className="relative overflow-x-auto scroll-fade-x">
    <table className="w-full min-w-[34rem] table-fixed border-collapse border-y border-loam/40 text-left">
      <caption className="sr-only">
        Evidence for {strategyName}: each fact, with the dataset, years and resolution it comes from
      </caption>
      <colgroup>
        <col className="w-[58%]" />
        <col className="w-[42%]" />
      </colgroup>
      <thead>
        <tr className="border-b border-line">
          <th scope="col" className={`${TH} pr-6`}>
            Fact
          </th>
          <th scope="col" className={TH}>
            Source
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={`${id}-${i}`} className="border-b border-line align-top last:border-b-0">
            <td className="py-3.5 pr-6 text-[16px] leading-[1.6] text-loam-2">
              <FigureText text={row.text} />
            </td>
            <td className="py-3.5">
              <SourceCell source={row.source} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

/** One "What does this mean?" for all the science terms used above, same look as the shared one. */
function Terms({ glossary, keys }: { glossary: Glossary; keys: string[] }) {
  const entries = keys.map((k) => glossary[k]).filter((e) => !!e && typeof e.term === "string" && typeof e.plain === "string");
  if (entries.length === 0) return null;
  return (
    <details className="group mt-4 text-small">
      <summary className="inline-flex cursor-pointer list-none flex-wrap items-center gap-x-1.5 rounded-md font-medium text-teal hover:underline [&::-webkit-details-marker]:hidden">
        <Icon name="info" size={16} />
        What does this mean?
        <Icon name="chevronDown" size={16} className="transition-transform duration-150 group-open:rotate-180" />
        <span className="font-normal text-muted">{entries.map((e) => e.term).join(" · ")}</span>
      </summary>
      <dl className="m-0 mt-2 flex flex-col gap-3 rounded-control border-l-2 border-teal bg-teal-soft px-4 py-3.5 text-loam">
        {entries.map((e) => (
          <div key={e.term}>
            <dt className="font-medium">{e.term}</dt>
            <dd className="m-0 text-loam-2">{e.plain}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

/** "Not enough data", with the reason, for a part the data leaves empty. */
function Nothing({ children }: { children: ReactNode }) {
  return <EmptyState>{children}</EmptyState>;
}

function Bullets({ items, icon, iconClass }: { items: string[]; icon: "check" | "info"; iconClass: string }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
      {items.map((item, i) => (
        <li key={i} className="flex items-start gap-3 text-[16px] leading-[1.55] text-loam">
          <Icon name={icon} size={20} className={`mt-[3px] ${iconClass}`} />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

function Part({
  n,
  id,
  title,
  level,
  last = false,
  tone = "default",
  caption,
  children,
}: {
  n: number;
  id: string;
  title: string;
  level: 2 | 3;
  last?: boolean;
  tone?: "default" | "clay";
  /** A small line under the part: where it comes from, or how far to trust it. */
  caption?: ReactNode;
  children: ReactNode;
}) {
  const Heading = level === 3 ? "h3" : "h2";
  return (
    <section
      aria-labelledby={`${id}-title`}
      className={`grid grid-cols-[40px_minmax(0,1fr)] items-baseline gap-x-3 ${last ? "" : "mb-8 border-b border-line pb-8"}`}
    >
      <span aria-hidden="true" className={`figure text-[13px] font-medium ${tone === "clay" ? "text-clay" : "text-teal"}`}>
        {pad(n)}
      </span>
      <div className="min-w-0">
        <Heading id={`${id}-title`} className={`${level === 3 ? "text-h4" : "text-h3"} text-loam`}>
          {title}
        </Heading>
        <div className="mt-3.5">{children}</div>
        {caption ? <div className="mt-3.5 text-caption text-muted">{caption}</div> : null}
      </div>
    </section>
  );
}

export function FivePart({ strategy, headingLevel = 2, expertLabel = "your extension agent", glossary }: FivePartProps) {
  const id = `five-${strategy.id.replace(/[^A-Za-z0-9_-]/g, "-")}`;
  const why = typeof strategy.why === "string" ? strategy.why.trim() : "";
  const evidence = (Array.isArray(strategy.evidence) ? strategy.evidence : []).filter(isEvidence);
  const benefits = textList(strategy.benefits);
  const gaps = textList(strategy.gaps);
  const checks = textList(strategy.checkLocally);
  const terms = glossaryKeysFor(strategy, glossary);

  return (
    <div>
      <Part
        n={1}
        id={`${id}-why`}
        title="Why we suggest it"
        level={headingLevel}
        caption={why ? "Exo Crop's reading of the evidence below, not a measurement on your field." : null}
      >
        {why ? (
          <p className="max-w-[34em] text-[17px] leading-[1.6] text-loam">{why}</p>
        ) : (
          <Nothing>No plain-language reason is on file for this rotation, so none is shown rather than a guess.</Nothing>
        )}
      </Part>

      <Part
        n={2}
        id={`${id}-evidence`}
        title="The evidence"
        level={headingLevel}
        caption={
          evidence.length > 0 ? (
            <SourceCaption
              sources={evidence.map((e) => e.source)}
              note="Each fact above names its dataset, years and resolution."
            />
          ) : null
        }
      >
        {evidence.length > 0 ? (
          <EvidenceTable id={id} rows={evidence} strategyName={strategy.name} />
        ) : (
          <Nothing>
            No sourced facts are on file for this rotation, so there is no evidence to list. Treat its scores as
            unchecked until there is.
          </Nothing>
        )}
        {glossary && terms.length > 0 ? <Terms glossary={glossary} keys={terms} /> : null}
      </Part>

      <Part
        n={3}
        id={`${id}-gain`}
        title="What you gain"
        level={headingLevel}
        caption={benefits.length > 0 ? "Estimates from the evidence above, not promises." : null}
      >
        {benefits.length > 0 ? (
          <Bullets items={benefits} icon="check" iconClass="text-teal" />
        ) : (
          <Nothing>No benefits are listed for this rotation in the data.</Nothing>
        )}
      </Part>

      <Part
        n={4}
        id={`${id}-unknown`}
        title="What we don't know"
        level={headingLevel}
        caption={gaps.length > 0 ? "Things the data cannot tell us yet. Naming them is part of the advice." : null}
      >
        {gaps.length > 0 ? (
          <Bullets items={gaps} icon="info" iconClass="text-muted" />
        ) : (
          <Nothing>
            No open questions are listed for this rotation. That does not mean there are none: ask {expertLabel} what
            we may have missed.
          </Nothing>
        )}
      </Part>

      <Part n={5} id={`${id}-check`} title={`Check with ${expertLabel}`} level={headingLevel} tone="clay" last>
        <div className="rounded-control border border-clay bg-[color-mix(in_oklab,var(--color-clay)_7%,var(--color-paper))] p-5 text-loam">
          <p className="max-w-[32em] text-[15px] leading-[1.55] text-loam-2">
            Satellites see kilometres, not your fence line, so these are worth confirming with {expertLabel} before you change anything.
          </p>
          {checks.length > 0 ? (
            <ul className="m-0 mt-3.5 flex list-none flex-col gap-2.5 p-0">
              {checks.map((item, i) => (
                <li key={i} className="flex items-start gap-3 text-[16px] leading-[1.55] text-loam">
                  <span aria-hidden="true" className="mt-[9px] size-2 shrink-0 rounded-full bg-clay" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-3.5">
              <Nothing>
                No local checks are listed for this rotation. Still confirm it with {expertLabel} before you change
                anything.
              </Nothing>
            </div>
          )}
          <p className="mt-4 border-t border-clay/30 pt-3.5 text-[15px] leading-[1.55] text-loam">
            <span className="font-medium">This is advice, not an order.</span> You know your field best, and the choice is yours.
          </p>
        </div>
      </Part>
    </div>
  );
}
