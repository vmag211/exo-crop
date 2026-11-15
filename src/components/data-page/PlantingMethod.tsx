// "How the planting advice works": the look-alike-seasons baseline and the neural network, in
// plain words, with two to-scale diagrams. Everything here describes the method in pipeline/model/
// (read-only for this page). It states no test score: scores belong beside each field's advice.

import Link from "next/link";
import type { ReactNode } from "react";

import { toContractSource, type ResolvedDataset } from "@/components/data-page/registry";
import { Card } from "@/components/shared/Card";
import { mmToInches } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import { fieldHref } from "@/components/shared/nav";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { EmptyState } from "@/components/shared/States";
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
export function DrySpellDefinition() {
  return (
    <div className="mt-6 max-w-[40ch] border-l-2 border-clay pl-4">
      <p className="text-[13px] text-muted">A damaging dry spell</p>
      <p className="mt-1 text-[17px] leading-[1.45] text-loam">
        <Fig>{MODEL.drySpellDays} or more days</Fig> in a row with less than{" "}
        <Fig>
          {MODEL.dryDayMm} mm ({mmToInches(MODEL.dryDayMm, 2)})
        </Fig>{" "}
        of rain each day, starting within <Fig>{MODEL.horizonDays} days</Fig> of sowing.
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

function WindowDiagram({ sources }: { sources: Source[] }) {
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
          <h4 className="text-h4">What the model reads, and what it is asked</h4>
          <p className="mt-1 text-small text-muted">Days before and after a sowing day, drawn to scale.</p>
        </figcaption>

        <div className="relative -mx-1 overflow-x-auto px-1 scroll-fade-x">
        <div
          role="img"
          aria-label={`A timeline of ${total} days. The ${MODEL.historyDays} days before the sowing day are split into four windows the model reads: ${MODEL.windows
            .map(([from, to]) => `${to} to ${from} days back`)
            .join(", ")}. The ${MODEL.horizonDays} days after the sowing day are the outlook: the model is asked whether a run of ${MODEL.drySpellDays} dry days starts there.`}
          className="mt-5 min-w-[38rem]"
        >
          <div className="relative h-6 text-[13px] font-medium text-loam">
            <span className="absolute left-0 top-0">Reads the last {MODEL.historyDays} days</span>
            <span className="absolute top-0 whitespace-nowrap" style={{ left: `calc(${pct(0)}% + 10px)` }}>
              Asked about the next {MODEL.horizonDays}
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
              A dry spell:
              <span className="figure block">{MODEL.drySpellDays} dry days</span>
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
              days before sowing
            </span>
            <span className="absolute top-0 -translate-x-1/2 font-medium text-loam" style={{ left: `${pct(0)}%` }}>
              Sowing day
            </span>
            <span
              className="absolute top-0 -translate-x-1/2"
              style={{ left: `${pct(MODEL.horizonDays * 0.62)}%` }}
            >
              days after
            </span>
          </div>
        </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 sm:grid-cols-[168px_minmax(0,1fr)] gap-x-4 gap-y-1.5 border-t border-line pt-4 text-[15px] leading-[1.45]">
          <dt className="text-muted">In each of the four windows</dt>
          <dd className="text-loam-2">Total rain, and average soil moisture in the root zone.</dd>
          <dt className="text-muted">From the last 14 days</dt>
          <dd className="text-loam-2">
            Soil moisture today and how it changed, the number of dry days, the hottest high, and how drying the air
            was.
          </dd>
          <dt className="text-muted">From all {MODEL.historyDays} days</dt>
          <dd className="text-loam-2">The longest run of dry days.</dd>
          <dt className="text-muted">From the calendar</dt>
          <dd className="text-loam-2">The time of year, and how far the date is from the usual start of the season.</dd>
        </dl>

        <SourceCaption sources={sources} note="Windows and thresholds as set in the model code." className="mt-4" />
      </figure>
    </Card>
  );
}

// ---------------------------------------------------------------- diagram 2: learn and test years

function YearSplit({
  rain,
  soil,
}: {
  rain: ResolvedDataset | undefined;
  soil: ResolvedDataset | undefined;
}) {
  const first = rain?.span?.start;
  const last = rain?.span ? (rain.span.end ?? MODEL.testTo) : undefined;
  if (first === undefined || last === undefined || last < MODEL.testFrom || first >= MODEL.testFrom) {
    return (
      <EmptyState>
        We do not have the years of the rainfall record yet, so we cannot draw which seasons the methods
        learn from and which are held back. The split itself is fixed: seasons from {MODEL.testFrom} on are kept for
        testing.
      </EmptyState>
    );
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
      label: `Before ${soil?.short ?? "the soil-moisture record"}`,
      who: "Too early to find good sowing days, so little is learned here.",
      cell: "bg-line",
    },
    {
      key: "both",
      from: soilStart,
      to: MODEL.testFrom - 1,
      label: "Learning years",
      who: "Both methods learn here.",
      cell: "bg-teal-soft ring-1 ring-inset ring-teal/30",
    },
    {
      key: "test",
      from: MODEL.testFrom,
      to: testTo,
      label: "Held back",
      who: "Both are scored here.",
      cell: "bg-teal",
    },
  ].filter((g) => g.to >= g.from);

  return (
    <Card>
      <figure>
        <figcaption>
          <h4 className="text-h4">Both methods are scored on seasons they never saw</h4>
          <p className="mt-1 text-small text-muted">
            Each block is one year of record, {first} to {testTo}.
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
          note={`Seasons from ${MODEL.testFrom} on are held back, as set in the training code. With ${
            soil?.short ?? "satellite soil moisture"
          } as the soil-moisture input, the network can learn only from the years that record covers.`}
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

export function PlantingMethod({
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
  const rainName = rain?.short ?? "the satellite rainfall record";
  const soilName = soil?.short ?? "satellite soil moisture";
  const heatName = heat?.short ?? "NASA's weather record";
  const forecastName = forecast?.short ?? "the weather forecast";
  const surveyName = soilSurvey?.short ?? "the soil survey";

  return (
    <div>
      <ol>
        <Step n={1} title="Mark the good sowing days in the record">
          <p>
            Going back through the record, we mark every day that looked right for sowing: at least{" "}
            <Fig>
              {MODEL.rainTriggerMm} mm ({mmToInches(MODEL.rainTriggerMm)})
            </Fig>{" "}
            of rain in the past <Fig>{MODEL.rainWindowDays} days</Fig>, and a root zone that is not in the driest{" "}
            <Fig>{MODEL.soilPercentile}%</Fig> of that spot&apos;s own record. For each of those days we then look at
            what followed: did a damaging dry spell start within <Fig>{MODEL.horizonDays} days</Fig>, or not?
          </p>
          <p>
            Only the months when crops are sown count. Around Charlotte that is March to June and September to
            November.
          </p>
        </Step>

        <Step n={2} title="Count the look-alike seasons">
          <p>
            The simple method comes first. For a calendar date, take every past year and look at the two weeks around
            that date, <Fig>{MODEL.lookAlikeDays} days</Fig> either side. Count the years in which a good sowing day
            was followed by a dry spell. This is where the wording &ldquo;in X of the past Y years&rdquo; on the
            planting page comes from.
          </p>
          <p>
            Each year counts once, so one wet year full of good days cannot outvote a dry one. With only a few
            look-alike years, the count is pulled toward the spot&apos;s long-run average, so two years of record can
            never read as 0% or 100%. Fewer than <Fig>{MODEL.minLookAlikeYears}</Fig> look-alike years is marked as
            low confidence.
          </p>
        </Step>

        <Step n={3} title="Let a small neural network read the last 60 days">
          <p>
            The second method is a small neural network, with two hidden layers of{" "}
            <Fig>
              {MODEL.hiddenLayers[0]} and {MODEL.hiddenLayers[1]}
            </Fig>{" "}
            units. Where the look-alike count knows only the date, the network reads how the last{" "}
            <Fig>{MODEL.historyDays} days</Fig> actually went: <Fig>{MODEL.inputs}</Fig> numbers in all. Rain comes
            from {rainName}, root-zone soil moisture from {soilName}, heat and dry air from {heatName}.
          </p>
          <WindowDiagram sources={contractSources([rain, soil, heat])} />
          <p>
            Its output is adjusted so the percentages mean what they say, using blocks of years inside the learning
            period. A second kind of model, gradient boosting, is trained on the same seasons as a cross-check; we
            keep the network unless the cross-check scores clearly better on the held-back seasons.
          </p>
        </Step>

        <Step n={4} title="Test both on seasons they never saw">
          <p>
            Both methods learn only from seasons before <Fig>{MODEL.testFrom}</Fig>. The seasons from{" "}
            <Fig>
              {MODEL.testFrom} to {MODEL.testTo}
            </Fig>{" "}
            are held back: neither method learns from them. We use them to score both methods, and also to decide
            whether the cross-check model replaces the network (it must beat the network by a clear margin on those
            same seasons). Where both regions have data, a network trained only on the Charlotte area is also scored
            on Honduras: a place it never saw, not just years.
          </p>
          <YearSplit rain={rain} soil={soil} />
          <dl className="grid max-w-[70ch] grid-cols-1 gap-x-4 sm:grid-cols-[144px_minmax(0,1fr)] gap-y-2 text-base leading-[1.5]">
            <dt className="font-medium text-loam">Brier score</dt>
            <dd>The average squared gap between the chance we gave and what happened. Zero is perfect.</dd>
            <dt className="font-medium text-loam">Brier skill score</dt>
            <dd>
              How much better the network does than the look-alike count. Above zero, the network adds something. At
              zero or below, it adds nothing and the look-alike count would do as well.
            </dd>
            <dt className="font-medium text-loam">Reliability</dt>
            <dd>
              When we say 30%, a dry spell should follow about 3 times in 10. We check this in{" "}
              <Fig>{MODEL.reliabilityBands}</Fig> bands of risk.
            </dd>
          </dl>
          <div className="rounded-card border border-line bg-teal-soft px-5 py-4 text-loam">
            <p className="max-w-[66ch]">
              We do not quote a test score on this page. The score from the latest run is written beside each
              field&apos;s planting advice, under &ldquo;How sure are we?&rdquo;.
              {sampleData
                ? " The example fields hold sample values, so a score shown there is not a real test result."
                : ""}
            </p>
            {exampleFields.length > 0 ? (
              <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-base">
                {exampleFields.map((f) => (
                  <li key={f.id}>
                    <Link
                      href={fieldHref(f.id, { view: "plant" })}
                      className="inline-flex items-center gap-1.5 rounded-sm font-medium text-teal underline decoration-teal/40 underline-offset-[3px] hover:decoration-teal"
                    >
                      When to plant: {f.name}
                      <Icon name="arrowRight" size={16} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </Step>

        <Step n={5} title="Add the forecast and the soil water bucket">
          <p>
            Past seasons give each of the next <Fig>{MODEL.calendarDays} days</Fig> a starting risk. The{" "}
            <Fig>{MODEL.forecastDays}-day</Fig> forecast from {forecastName} then moves it: a run of{" "}
            <Fig>{MODEL.drySpellDays} dry days</Fig> in the forecast pushes the risk up sharply. The forecast gets
            more weight when more of it lies ahead of the sowing day, up to <Fig>{MODEL.forecastWeightMaxPct}%</Fig>,
            and less as it runs out, down to <Fig>{MODEL.forecastWeightMinPct}%</Fig>. That mix is a rule of thumb we
            set by hand. The model did not learn it.
          </p>
          <p>
            Last comes the soil water bucket. Its size is the water your soil can hold in the top{" "}
            <Fig>100 cm</Fig>, from {surveyName}, and we assume <Fig>{MODEL.rainSoakInPct}%</Fig> of forecast rain
            soaks in. If the bucket sits below the &ldquo;enough to plant&rdquo; line, the day&apos;s risk is raised,
            because seed may not sprout before the next rain.
          </p>
        </Step>
      </ol>

      <div className="mt-2 border-t border-line pt-8">
        <h3 className="text-h3">What the model leaves out</h3>
        <ul className="mt-3 max-w-[70ch] space-y-2 text-loam-2">
          {[
            "Soil temperature, seed depth and crop variety are not modeled.",
            "Good sowing days cluster inside the same wet week, so the model has seen fewer truly separate seasons than the count of days suggests.",
            `With ${soilName} as an input, the network can learn only from the years that record covers.`,
            "The held-back seasons also helped choose the model, so a score on them is a little optimistic.",
            "When the trained network is not available, the calendar uses the look-alike count alone and says so.",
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
