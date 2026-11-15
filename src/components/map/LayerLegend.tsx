// Legend for the active map layer: the title and unit from the layer file, the 5 colour bands with
// their numbers, the words for each end, and how many squares fall in each band in the year shown.
// Every number is read from the file: the scale runs from the lowest to the highest value in it.

import { type ParsedLayer, formatValue, indexRange, yearSpan, yearStats } from "@/components/map/layerModel";

const BAR_MAX_PX = 26;

/** "Summer water stress (rain minus crop water use)" -> the name, and the bracketed part on its own line. */
function splitTitle(title: string): { main: string; note: string | null } {
  const at = title.indexOf(" (");
  if (at <= 0 || !title.endsWith(")")) return { main: title, note: null };
  return { main: title.slice(0, at), note: title.slice(at + 1) };
}

export function LayerLegend({ layer, yearIndex }: { layer: ParsedLayer; yearIndex: number }) {
  const stats = yearStats(layer, yearIndex);
  const year = layer.years[yearIndex];
  const count = layer.steps.length;
  const { main: titleMain, note: titleNote } = splitTitle(layer.title);
  // A unit written "index 0–1" is a score on that scale; any other unit is shown as the file gives it.
  const range = indexRange(layer.unit);
  const scaleLine = range ? `A score from ${range.lo} to ${range.hi}` : layer.unit ? `Unit: ${layer.unit}` : "Unit not recorded";
  const peak = stats ? Math.max(1, ...stats.counts) : 1;
  const edges = layer.edges;
  // Cells drawn hatched on the map: no number that year (every cell, when none has one).
  const noData = layer.cells.length - (stats ? stats.valid : 0);
  // The two ends of the break-point row are pinned to the edges and 57 px is all each step gets.
  // Labels of 5 or more characters would touch, so then the two break points beside the ends go.
  const crowded = edges !== null && edges.length > 4 && edges.some((edge) => formatValue(layer, edge).length > 4);

  return (
    <div className="rounded-control border border-line bg-paper px-4 py-3.5">
      <h3 className="text-[16px] leading-snug">
        {titleMain}
        {titleNote ? <span className="block text-[14px] font-normal text-muted">{titleNote}</span> : null}
      </h3>
      <p className="mt-1 text-[13px] leading-snug text-muted">{scaleLine}</p>

      <p className="mt-3.5 text-[13px] leading-snug text-muted">
        How many <span className="figure">{layer.cellKm}</span> km squares fall in each colour band, <span className="figure">{year}</span>
      </p>
      <ol className="mt-1.5 grid gap-x-0.5" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
        {layer.steps.map((step, i) => {
          const cells = stats ? stats.counts[i] : 0;
          return (
            <li key={step.label} className="flex min-w-0 flex-col">
              <span aria-hidden="true" className="flex h-11 flex-col items-center justify-end">
                <span className="figure text-[13px] leading-none text-loam-2">{cells}</span>
                <span
                  className="mt-1 w-full rounded-t-[3px] bg-loam/20 transition-[height] duration-200 ease-out"
                  style={{ height: `${((cells / peak) * BAR_MAX_PX).toFixed(1)}px` }}
                />
              </span>
              <span
                aria-hidden="true"
                className={`h-3.5 border border-loam/10 ${i === 0 ? "rounded-l-[4px]" : ""} ${i === count - 1 ? "rounded-r-[4px]" : ""}`}
                style={{ background: step.color }}
              />
              {edges ? null : (
                <span aria-hidden="true" className="figure mt-1.5 text-center text-[14px] leading-none text-loam-2">
                  {step.label}
                </span>
              )}
              <span className="sr-only">
                Colour band {step.label}
                {layer.unit && !range ? ` ${layer.unit}` : ""}: {cells} {cells === 1 ? "square" : "squares"} in {year}.
              </span>
            </li>
          );
        })}
      </ol>

      {/* Continuous layers: the number where each step starts, under the joins. */}
      {edges ? (
        <div aria-hidden="true" className="figure relative mt-1.5 h-4 text-[14px] leading-none text-loam-2">
          {edges.map((edge, i) => {
            if (crowded && (i === 1 || i === edges.length - 2)) return null;
            const end = i === 0 ? "left-0" : i === edges.length - 1 ? "right-0" : "-translate-x-1/2";
            return (
              <span key={edge} className={`absolute top-0 ${end}`} style={i === 0 || i === edges.length - 1 ? undefined : { left: `${(i / count) * 100}%` }}>
                {formatValue(layer, edge)}
              </span>
            );
          })}
        </div>
      ) : null}

      <div className="mt-2.5 flex justify-between gap-3 text-[13px] leading-snug text-loam-2">
        <span>{layer.legendLow ?? "Lower"}</span>
        <span className="text-right">{layer.legendHigh ?? "Higher"}</span>
      </div>

      {/* Key for the hatched squares the map draws where a cell has no number that year. */}
      {noData > 0 ? (
        <p className="mt-2.5 flex items-center gap-2 text-[14px] leading-snug text-loam-2">
          <span aria-hidden="true" className="fill-bare-hatch h-3.5 w-6 shrink-0 rounded-[3px] border border-loam/10" />
          <span>
            No data: <span className="figure">{noData}</span> {noData === 1 ? "square" : "squares"} in <span className="figure">{year}</span>
          </span>
        </p>
      ) : null}

      <p className="mt-3 border-t border-line pt-3 text-[13px] leading-snug text-loam-2">
        {stats ? (
          stats.min === stats.max ? (
            <>
              In <span className="figure">{year}</span> every square is <span className="figure">{formatValue(layer, stats.min)}</span>.{" "}
            </>
          ) : (
            <>
              In <span className="figure">{year}</span> the squares run from <span className="figure">{formatValue(layer, stats.min)}</span> to{" "}
              <span className="figure">{formatValue(layer, stats.max)}</span>.{" "}
            </>
          )
        ) : (
          <>
            No square has a number in <span className="figure">{year}</span>.{" "}
          </>
        )}
        {layer.years.length > 1 ? (
          <>
            The colours cover every year, <span className="figure">{yearSpan(layer.years)}</span>, from <span className="figure">{formatValue(layer, layer.min)}</span> to{" "}
            <span className="figure">{formatValue(layer, layer.max)}</span>.
          </>
        ) : null}
      </p>
    </div>
  );
}
