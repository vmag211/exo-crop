// "How the planting advice works": the look-alike-seasons baseline and the neural network, in
// plain words, with two to-scale diagrams. Everything here describes the method in pipeline/model/
// (read-only for this page). It states no test score: scores belong beside each field's advice.

import Link from "next/link";
import type { ReactNode } from "react";

import { rich } from "@/components/data-page/rich";
import { toContractSource, type ResolvedDataset } from "@/components/data-page/registry";
import { Card } from "@/components/shared/Card";
import { mmToInches } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import { fieldHref } from "@/components/shared/nav";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { EmptyState } from "@/components/shared/States";
import { getT } from "@/lib/i18n/server";
import type { Source } from "@/lib/types";

// Method constants, copied from the pipeline code named beside each one.
const MODEL = {
  // pipeline/model/dataset.py, Params
  dryDayMm: 1,
  drySpellDays: 10,
  horizonDays: 30,
  historyDays: 60,
  /** Input windows as [from, to] days back, oldest first. */
  windows: [
    [60, 30],
    [30, 14],
    [14, 7],
    [7, 0],
  ] as const,
  rainTriggerMm: 20,
  rainWindowDays: 7,
  soilPercentile: 40,
  /** FEATURE_NAMES: 4 rain windows + 4 soil-moisture windows + 9 others. */
  inputs: 17,
  // pipeline/model/baseline.py
  lookAlikeDays: 7,
  minLookAlikeYears: 3,
  // pipeline/model/train.py
  testFrom: 2021,
  testTo: 2025,
  hiddenLayers: [32, 16] as const,
  reliabilityBands: 10,
  // pipeline/model/planting.py
  calendarDays: 14,
  forecastWeightMaxPct: 60,
  forecastWeightMinPct: 20,
  rainSoakInPct: 80,
  // pipeline/sources/openmeteo.py
  forecastDays: 16,
} as const;

function Fig({ children }: { children: ReactNode }) {
  return <span className="figure text-[0.94em] sm:whitespace-nowrap text-loam">{children}</span>;
}

/** The one-sentence definition the whole method hangs on. */
export async function DrySpellDefinition() {
  const t = await getT();
  return (
    <div className="mt-6 max-w-[40ch] border-l-2 border-clay pl-4">
      <p className="text-[13px] text-muted">{t("dataPage.method.dry.title")}</p>
      <p className="mt-1 text-[17px] leading-[1.45] text-loam">
        <Fig>{t("dataPage.method.dry.days", { count: MODEL.drySpellDays })}</Fig> {t("dataPage.method.dry.a")}{" "}
        <Fig>
          {MODEL.dryDayMm} mm ({mmToInches(MODEL.dryDayMm, 2)})
        </Fig>{" "}
        {t("dataPage.method.dry.b")} <Fig>{t("dataPage.method.days", { count: MODEL.horizonDays })}</Fig>{" "}
        {t("dataPage.method.dry.c")}
      </p>
    </div>
  );
}

function contractSources(items: readonly (ResolvedDataset | undefined)[]): Source[] {
  return items.flatMap((d) => {
    const source = d ? toContractSource(d.source) : null;
    return source ? [source] : [];
  });
}

// ---------------------------------------------------------------- diagram 1: the windows

async function WindowDiagram({ sources }: { sources: Source[] }) {
  const t = await getT();
  const total = MODEL.historyDays + MODEL.horizonDays;
  const pct = (day: number) => ((day + MODEL.historyDays) / total) * 100;
  const tints = ["bg-sky/15", "bg-sky/25", "bg-sky/40", "bg-sky/55"];
  // An example spell, placed late in the outlook so the label fits beside it.
  const spellStart = MODEL.horizonDays - MODEL.drySpellDays - 4;
  const ticks = [...MODEL.windows.map(([from]) => -from), 0, MODEL.horizonDays];

  return (
    <Card>
      <figure>
        <figcaption>
          <h4 className="text-h4">{t("dataPage.method.win.title")}</h4>
          <p className="mt-1 text-small text-muted">{t("dataPage.method.win.sub")}</p>
        </figcaption>

        <p className="mt-4 text-caption text-muted md:hidden">{t("dataPage.diagram.swipe")}</p>
        <div className="relative -mx-1 overflow-x-auto px-1 scroll-fade-x">
        <div
          role="img"
          aria-label={t("dataPage.method.win.aria", {
            total,
            history: MODEL.historyDays,
            windows: MODEL.windows.map(([from, to]) => t("dataPage.method.win.range", { from, to })).join(", "),
            horizon: MODEL.horizonDays,
            spell: MODEL.drySpellDays,
          })}
          className="mt-5 min-w-[38rem]"
        >
          <div className="relative h-6 text-[13px] font-medium text-loam">
            <span className="absolute left-0 top-0">
              {t("dataPage.method.win.reads", { count: MODEL.historyDays })}
            </span>
            <span className="absolute top-0 whitespace-nowrap" style={{ left: `calc(${pct(0)}% + 10px)` }}>
              {t("dataPage.method.win.asked", { count: MODEL.horizonDays })}
            </span>
          </div>

          <div className="relative h-12">
            {MODEL.windows.map(([from, to], i) => (
              <span
                key={from}
                className={`absolute inset-y-0 border-r-2 border-paper ${tints[i]} ${i === 0 ? "rounded-l-md" : ""}`}
                style={{ left: `${pct(-from)}%`, width: `${pct(-to) - pct(-from)}%` }}
              />
            ))}
            <span
              className="absolute inset-y-0 rounded-r-md border border-dashed border-loam-2 bg-cream"
              style={{ left: `${pct(0)}%`, right: 0 }}
            />
            <span
              className="absolute inset-y-2.5 rounded-sm bg-clay"
              style={{ left: `${pct(spellStart)}%`, width: `${pct(MODEL.drySpellDays) - pct(0)}%` }}
            />
            <span
              className="absolute top-1/2 -translate-y-1/2 whitespace-nowrap text-right text-[12.5px] leading-tight text-loam"
              style={{ right: `calc(${100 - pct(spellStart)}% + 8px)` }}
            >
              {t("dataPage.method.win.spell")}
              <span className="figure block">{t("dataPage.method.win.spellDays", { count: MODEL.drySpellDays })}</span>
            </span>
            <span
              className="absolute -inset-y-1.5 w-0.5 -translate-x-1/2 rounded-full bg-loam"
              style={{ left: `${pct(0)}%` }}
            />
          </div>

          <div className="relative mt-2 h-5">
            {ticks.map((day, i) => (
              <span
                key={`${day}-${i}`}
                className={`figure absolute top-0 text-[12.5px] text-loam-2 ${
                  i === 0 ? "" : i === ticks.length - 1 ? "-translate-x-full" : "-translate-x-1/2"
                }`}
                style={{ left: `${pct(day)}%` }}
              >
                {Math.abs(day)}
              </span>
            ))}
          </div>
          <div className="relative h-5 text-[13px] text-muted">
            <span className="absolute top-0 -translate-x-1/2" style={{ left: `${pct(-MODEL.historyDays / 2)}%` }}>
              {t("dataPage.method.win.before")}
            </span>
            <span className="absolute top-0 -translate-x-1/2 font-medium text-loam" style={{ left: `${pct(0)}%` }}>
              {t("dataPage.method.win.sowing")}
            </span>
            <span
              className="absolute top-0 -translate-x-1/2"
              style={{ left: `${pct(MODEL.horizonDays * 0.62)}%` }}
            >
              {t("dataPage.method.win.after")}
            </span>
          </div>
        </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 sm:grid-cols-[168px_minmax(0,1fr)] gap-x-4 gap-y-1.5 border-t border-line pt-4 text-[15px] leading-[1.45]">
          <dt className="text-muted">{t("dataPage.method.win.in4.t")}</dt>
          <dd className="text-loam-2">{t("dataPage.method.win.in4.d")}</dd>
          <dt className="text-muted">{t("dataPage.method.win.last14.t")}</dt>
          <dd className="text-loam-2">{t("dataPage.method.win.last14.d")}</dd>
          <dt className="text-muted">{t("dataPage.method.win.all.t", { count: MODEL.historyDays })}</dt>
          <dd className="text-loam-2">{t("dataPage.method.win.all.d")}</dd>
          <dt className="text-muted">{t("dataPage.method.win.cal.t")}</dt>
          <dd className="text-loam-2">{t("dataPage.method.win.cal.d")}</dd>
        </dl>

        <SourceCaption sources={sources} note={t("dataPage.method.win.note")} className="mt-4" />
      </figure>
    </Card>
  );
}

// ---------------------------------------------------------------- diagram 2: learn and test years

async function YearSplit({
  rain,
  soil,
}: {
  rain: ResolvedDataset | undefined;
  soil: ResolvedDataset | undefined;
}) {
  const t = await getT();
  const first = rain?.span?.start;
  const last = rain?.span ? (rain.span.end ?? MODEL.testTo) : undefined;
  if (first === undefined || last === undefined || last < MODEL.testFrom || first >= MODEL.testFrom) {
    return <EmptyState>{t("dataPage.method.split.empty", { year: String(MODEL.testFrom) })}</EmptyState>;
  }
  const soilStart = soil?.span ? Math.min(Math.max(soil.span.start, first), MODEL.testFrom) : first;
  const testTo = Math.min(last, MODEL.testTo);

  // Finding a "good sowing day" needs a soil-moisture reading (dataset.py is_trigger), so seasons
  // before the soil-moisture record add almost nothing to what either method learns.
  const groups = [
    {
      key: "early",
      from: first,
      to: soilStart - 1,
      label: t("dataPage.method.split.before", { name: soil?.short ?? t("dataPage.method.split.soilRecord") }),
      who: t("dataPage.method.split.earlyWho"),
      cell: "bg-line",
    },
    {
      key: "both",
      from: soilStart,
      to: MODEL.testFrom - 1,
      label: t("dataPage.method.split.learn"),
      who: t("dataPage.method.split.bothWho"),
      cell: "bg-teal-soft ring-1 ring-inset ring-teal/30",
    },
    {
      key: "test",
      from: MODEL.testFrom,
      to: testTo,
      label: t("dataPage.method.split.held"),
      who: t("dataPage.method.split.scored"),
      cell: "bg-teal",
    },
  ].filter((g) => g.to >= g.from);

  return (
    <Card>
      <figure>
        <figcaption>
          <h4 className="text-h4">{t("dataPage.method.split.title")}</h4>
          <p className="mt-1 text-small text-muted">
            {t("dataPage.method.split.sub", { first: String(first), last: String(testTo) })}
          </p>
        </figcaption>
        <ol className="mt-5 flex gap-1.5">
          {groups.map((g) => {
            const count = g.to - g.from + 1;
            return (
              <li key={g.key} className="flex min-w-0 flex-col justify-end" style={{ flex: `${count} 1 0%` }}>
                <p className="text-[13px] font-medium leading-tight text-loam">{g.label}</p>
                <div aria-hidden="true" className="mt-2 flex gap-px">
                  {Array.from({ length: count }, (_, i) => (
                    <span key={i} className={`h-8 flex-1 first:rounded-l-sm last:rounded-r-sm ${g.cell}`} />
                  ))}
                </div>
                <p className="figure mt-2 text-[13px] text-loam">
                  {g.from === g.to ? g.from : `${g.from}–${g.to}`}
                </p>
                <p className="mt-0.5 text-[13px] leading-snug text-loam-2">{g.who}</p>
              </li>
            );
          })}
        </ol>
        <SourceCaption
          sources={contractSources([rain, soil])}
          note={t("dataPage.method.split.note", {
            year: String(MODEL.testFrom),
            name: soil?.short ?? t("dataPage.method.split.satSoil"),
          })}
          className="mt-4"
        />
      </figure>
    </Card>
  );
}

// ---------------------------------------------------------------- the steps

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[32px_minmax(0,1fr)] border-t border-line py-7 sm:grid-cols-[44px_minmax(0,1fr)] first:border-t-0 first:pt-0">
      <span aria-hidden="true" className="figure pt-0.5 text-[15px] text-muted">
        {String(n).padStart(2, "0")}
      </span>
      <div className="min-w-0">
        <h3 className="text-h3">{title}</h3>
        <div className="mt-2.5 space-y-3 text-loam-2 [&>p]:max-w-[66ch]">{children}</div>
      </div>
    </li>
  );
}

export async function PlantingMethod({
  rain,
  soil,
  heat,
  forecast,
  soilSurvey,
  exampleFields,
  sampleData,
}: {
  /** Daily rainfall record (GPM IMERG). */
  rain: ResolvedDataset | undefined;
  /** Root-zone soil moisture (SMAP). */
  soil: ResolvedDataset | undefined;
  /** Heat and dry air (NASA POWER). */
  heat: ResolvedDataset | undefined;
  /** The forecast (Open-Meteo). */
  forecast: ResolvedDataset | undefined;
  /** Soil survey (SSURGO). */
  soilSurvey: ResolvedDataset | undefined;
  exampleFields: readonly { id: string; name: string }[];
  /** True while the field files hold sample numbers. */
  sampleData: boolean;
}) {
  const t = await getT();
  const rainName = rain?.short ?? t("dataPage.method.names.rain");
  const soilName = soil?.short ?? t("dataPage.method.names.soil");
  const heatName = heat?.short ?? t("dataPage.method.names.heat");
  const forecastName = forecast?.short ?? t("dataPage.method.names.forecast");
  const surveyName = soilSurvey?.short ?? t("dataPage.method.names.survey");
  const days = (count: number) => <Fig>{t("dataPage.method.days", { count })}</Fig>;

  return (
    <div>
      <ol>
        <Step n={1} title={t("dataPage.method.s1.title")}>
          <p>
            {rich(t("dataPage.method.s1.p1"), {
              rainMm: (
                <Fig>
                  {MODEL.rainTriggerMm} mm ({mmToInches(MODEL.rainTriggerMm)})
                </Fig>
              ),
              rainDays: days(MODEL.rainWindowDays),
              percentile: <Fig>{MODEL.soilPercentile}%</Fig>,
              horizon: days(MODEL.horizonDays),
            })}
          </p>
          <p>{t("dataPage.method.s1.p2")}</p>
        </Step>

        <Step n={2} title={t("dataPage.method.s2.title")}>
          <p>{rich(t("dataPage.method.s2.p1"), { days: days(MODEL.lookAlikeDays) })}</p>
          <p>{rich(t("dataPage.method.s2.p2"), { minYears: <Fig>{MODEL.minLookAlikeYears}</Fig> })}</p>
        </Step>

        <Step n={3} title={t("dataPage.method.s3.title")}>
          <p>
            {rich(t("dataPage.method.s3.p1", { rainName, soilName, heatName }), {
              layers: (
                <Fig>
                  {t("dataPage.method.s3.layers", { a: MODEL.hiddenLayers[0], b: MODEL.hiddenLayers[1] })}
                </Fig>
              ),
              history: days(MODEL.historyDays),
              inputs: <Fig>{MODEL.inputs}</Fig>,
            })}
          </p>
          <WindowDiagram sources={contractSources([rain, soil, heat])} />
          <p>{t("dataPage.method.s3.p2")}</p>
        </Step>

        <Step n={4} title={t("dataPage.method.s4.title")}>
          <p>
            {rich(t("dataPage.method.s4.p1"), {
              testFrom: <Fig>{MODEL.testFrom}</Fig>,
              testRange: (
                <Fig>{t("dataPage.method.s4.range", { from: String(MODEL.testFrom), to: String(MODEL.testTo) })}</Fig>
              ),
            })}
          </p>
          <YearSplit rain={rain} soil={soil} />
          <dl className="grid max-w-[70ch] grid-cols-1 gap-x-4 sm:grid-cols-[144px_minmax(0,1fr)] gap-y-2 text-base leading-[1.5]">
            <dt className="font-medium text-loam">{t("dataPage.method.s4.brier.t")}</dt>
            <dd>{t("dataPage.method.s4.brier.d")}</dd>
            <dt className="font-medium text-loam">{t("dataPage.method.s4.skill.t")}</dt>
            <dd>{t("dataPage.method.s4.skill.d")}</dd>
            <dt className="font-medium text-loam">{t("dataPage.method.s4.rel.t")}</dt>
            <dd>{rich(t("dataPage.method.s4.rel.d"), { bands: <Fig>{MODEL.reliabilityBands}</Fig> })}</dd>
          </dl>
          <div className="rounded-card border border-line bg-teal-soft px-5 py-4 text-loam">
            <p className="max-w-[66ch]">
              {t("dataPage.method.s4.noScore")}
              {sampleData ? t("dataPage.method.s4.sample") : ""}
            </p>
            {exampleFields.length > 0 ? (
              <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-base">
                {exampleFields.map((f) => (
                  <li key={f.id}>
                    <Link
                      href={fieldHref(f.id, { view: "plant" })}
                      className="inline-flex items-center gap-1.5 rounded-sm font-medium text-teal underline decoration-teal/40 underline-offset-[3px] hover:decoration-teal"
                    >
                      {t("dataPage.method.s4.link", { name: f.name })}
                      <Icon name="arrowRight" size={16} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </Step>

        <Step n={5} title={t("dataPage.method.s5.title")}>
          <p>
            {rich(t("dataPage.method.s5.p1", { forecastName }), {
              days: days(MODEL.calendarDays),
              forecastDays: <Fig>{t("dataPage.method.s5.forecastDays", { count: MODEL.forecastDays })}</Fig>,
              spellDays: <Fig>{t("dataPage.method.s5.spellDays", { count: MODEL.drySpellDays })}</Fig>,
              maxPct: <Fig>{MODEL.forecastWeightMaxPct}%</Fig>,
              minPct: <Fig>{MODEL.forecastWeightMinPct}%</Fig>,
            })}
          </p>
          <p>
            {rich(t("dataPage.method.s5.p2", { surveyName }), {
              depth: <Fig>100 cm</Fig>,
              soakPct: <Fig>{MODEL.rainSoakInPct}%</Fig>,
            })}
          </p>
        </Step>
      </ol>

      <div className="mt-2 border-t border-line pt-8">
        <h3 className="text-h3">{t("dataPage.method.leaves.title")}</h3>
        <ul className="mt-3 max-w-[70ch] space-y-2 text-loam-2">
          {[
            t("dataPage.method.leaves.1"),
            t("dataPage.method.leaves.2"),
            t("dataPage.method.leaves.3", { soilName }),
            t("dataPage.method.leaves.4"),
            t("dataPage.method.leaves.5"),
          ].map((line) => (
            <li key={line} className="grid grid-cols-[20px_minmax(0,1fr)] items-baseline">
              <span aria-hidden="true" className="mt-[0.6em] size-1.5 self-start rounded-full bg-clay" />
              {line}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
