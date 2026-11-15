// "Satellites see kilometers, not your fence line", drawn to scale: the size of one reading on the
// ground for every dataset that states one, on a scale where each step is 10 times larger, with the
// width of the example fields marked. Hand-built HTML and CSS; the rows are a real list, so the
// names and sizes are read out in order.

import { formatMetres, formatUsLength, type ResolvedDataset } from "@/components/data-page/registry";
import { Card } from "@/components/shared/Card";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { EmptyState } from "@/components/shared/States";

const SQ_M_PER_ACRE = 4046.86;
const GRID = "grid grid-cols-[176px_minmax(0,1fr)] gap-x-4";

type Mark = "finer" | "similar" | "coarser" | "plain";

// Teal for the data, wheat for the example fields (they are samples), clay for a warning: wider than one field.
const DOT: Record<Mark, string> = {
  finer: "bg-teal ring-2 ring-paper",
  similar: "bg-wheat ring-2 ring-loam",
  coarser: "bg-paper ring-2 ring-clay",
  plain: "bg-loam-2 ring-2 ring-paper",
};

const MARK_WORDS: Record<Exclude<Mark, "plain">, string> = {
  finer: "Smaller than one field",
  similar: "About the size of one field",
  coarser: "Wider than one field: check locally",
};

export function ResolutionScale({
  datasets,
  fieldAcres,
}: {
  datasets: readonly ResolvedDataset[];
  /** Acres of the example fields; their width (if square) is marked on the scale. */
  fieldAcres: readonly number[];
}) {
  const placed = datasets
    .flatMap((d) =>
      d.ground ? [{ key: d.key, name: d.short, metres: d.ground.metres, fromDegrees: d.ground.fromDegrees }] : [],
    )
    .sort((a, b) => a.metres - b.metres || a.name.localeCompare(b.name, "en"));
  const unplaced = datasets.filter((d) => d.ground === null && d.source.resolution);

  if (placed.length < 3) {
    return (
      <EmptyState>
        Fewer than three of the datasets listed here state a resolution in meters or kilometers, so
        there is nothing to compare on a scale. Each dataset&apos;s resolution is listed with it above.
      </EmptyState>
    );
  }

  const acres = fieldAcres.filter((a) => Number.isFinite(a) && a > 0);
  const widths = acres.map((a) => Math.sqrt(a * SQ_M_PER_ACRE));
  const band = widths.length > 0 ? { min: Math.min(...widths), max: Math.max(...widths) } : null;

  const sizes = [...placed.map((p) => p.metres), ...(band ? [band.min, band.max] : [])];
  const lo = Math.floor(Math.log10(Math.min(...sizes)));
  const hi = Math.max(Math.ceil(Math.log10(Math.max(...sizes))), lo + 1);
  const x = (metres: number) => ((Math.log10(metres) - lo) / (hi - lo)) * 100;
  const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => 10 ** (lo + i));

  const markOf = (metres: number): Mark =>
    !band ? "plain" : metres < band.min ? "finer" : metres > band.max ? "coarser" : "similar";
  const counts = { finer: 0, similar: 0, coarser: 0, plain: 0 };
  for (const p of placed) counts[markOf(p.metres)] += 1;

  const title = band
    ? `${counts.finer} of these ${placed.length} records see detail smaller than one field` +
      (counts.coarser > 0 ? `; ${counts.coarser} see only a wider area.` : ".")
    : "How much ground one reading covers, record by record.";

  const round10 = (m: number) => Math.round(m / 10) * 10;
  const bandLabel = band
    ? band.max - band.min < 10
      ? `about ${formatMetres(round10(band.min))} across`
      : `${round10(band.min).toLocaleString("en-US")} to ${formatMetres(round10(band.max))} across`
    : "";
  const acresLabel =
    acres.length > 1 && Math.min(...acres) !== Math.max(...acres)
      ? `${Math.min(...acres).toLocaleString("en-US")} to ${Math.max(...acres).toLocaleString("en-US")} acres`
      : acres.length > 0
        ? `${acres[0].toLocaleString("en-US")} acres`
        : "";

  const notes = [
    "Resolutions as listed for each dataset on this page; where one is a range, the coarser end is drawn.",
    placed.some((p) => p.fromDegrees) ? "Readings given in degrees are converted at about 111 km per degree." : "",
    band
      ? `Field width assumes a square field of ${acresLabel}, the size of the Charlotte-area example fields (about ${formatUsLength(band.min)} to ${formatUsLength(band.max)} across).`
      : "",
    unplaced.length > 0
      ? `Not on the scale, because they are not given as a distance: ${unplaced.map((d) => `${d.short} (${d.source.resolution})`).join("; ")}.`
      : "",
  ].filter(Boolean);

  return (
    <Card>
      <figure>
        <figcaption>
          <h3 className="text-h4">{title}</h3>
          <p className="mt-1 text-small text-muted">
            Size of one reading on the ground. Each step along the scale is 10 times larger.
          </p>
          {band ? (
            <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-loam-2">
              {(["finer", "similar", "coarser"] as const)
                .filter((m) => counts[m] > 0)
                .map((m) => (
                  <li key={m} className="inline-flex items-center gap-2">
                    <span aria-hidden="true" className={`size-3 rounded-full ${DOT[m]}`} />
                    {MARK_WORDS[m]}
                  </li>
                ))}
            </ul>
          ) : null}
        </figcaption>

        {/* On a phone the scale keeps its width and scrolls sideways in its own box. */}
        <div className="relative -mx-1 overflow-x-auto px-1 scroll-fade-x">
        <div className="relative mt-5 min-w-[40rem]">
          {/* Field-width label, sitting above the band it names. */}
          {band ? (
            <div className={`${GRID} text-[13px]`}>
              <span />
              <span className="relative block h-10">
                <span
                  className="absolute bottom-1 -translate-x-1/2 whitespace-nowrap text-center leading-tight text-loam"
                  style={{ left: `${(x(band.min) + x(band.max)) / 2}%` }}
                >
                  <span className="font-medium">Example fields near Charlotte</span>
                  <span className="figure block text-[12.5px] text-loam-2">{bandLabel}</span>
                </span>
              </span>
            </div>
          ) : null}

          <div className="relative">
            {/* Gridlines at each step of the scale, and the band of field widths. */}
            <div aria-hidden="true" className={`${GRID} pointer-events-none absolute inset-0`}>
              <span />
              <span className="relative">
                {ticks.map((t) => (
                  <span key={t} className="absolute inset-y-0 w-px bg-line" style={{ left: `${x(t)}%` }} />
                ))}
                {band ? (
                  <span
                    className="absolute inset-y-0 min-w-1.5 rounded-sm border-x border-wheat bg-wheat/25"
                    style={{ left: `${x(band.min)}%`, width: `${x(band.max) - x(band.min)}%` }}
                  />
                ) : null}
              </span>
            </div>

            <ol className="relative">
              {placed.map((p) => {
                const at = x(p.metres);
                const mark = markOf(p.metres);
                const labelLeft = at > 64;
                return (
                  <li key={p.key} className={`${GRID} h-7 items-center`}>
                    <span className="truncate font-mono text-[12px] text-loam">{p.name}</span>
                    <span className="relative block h-full">
                      {/* A track in line color, filled teal up to the size of one reading. */}
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-line"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-teal"
                        style={{ left: 0, width: `${at}%` }}
                      />
                      <span
                        aria-hidden="true"
                        className={`absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ${DOT[mark]}`}
                        style={{ left: `${at}%` }}
                      />
                      <span
                        className={`figure absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded-sm px-1 text-[12px] leading-none text-loam ${
                          labelLeft ? "bg-paper" : ""
                        }`}
                        style={labelLeft ? { right: `calc(${100 - at}% + 10px)` } : { left: `calc(${at}% + 10px)` }}
                      >
                        {p.fromDegrees ? "about " : ""}
                        {formatMetres(p.metres)}
                        {mark !== "plain" ? <span className="sr-only">, {MARK_WORDS[mark].toLowerCase()}</span> : null}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* The scale, in metric and in feet and miles. */}
          <div aria-hidden="true" className={`${GRID} mt-1 border-t border-loam-2/40 pt-1.5`}>
            <span className="text-caption font-medium text-muted">One reading covers</span>
            <span className="relative block h-9">
              {ticks.map((t, i) => (
                <span
                  key={t}
                  className={`absolute top-0 whitespace-nowrap leading-tight ${
                    i === 0 ? "" : i === ticks.length - 1 ? "-translate-x-full text-right" : "-translate-x-1/2 text-center"
                  }`}
                  style={{ left: `${x(t)}%` }}
                >
                  <span className="figure block text-[12.5px] text-loam-2">{formatMetres(t)}</span>
                  <span className="figure block text-[12px] text-muted">{formatUsLength(t)}</span>
                </span>
              ))}
            </span>
          </div>
        </div>
        </div>

        <SourceCaption sources={[]} note={notes.join(" ")} className="mt-4" />
      </figure>
    </Card>
  );
}
