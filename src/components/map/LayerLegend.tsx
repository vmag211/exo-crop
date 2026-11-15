// Legend for the active map layer: the title and unit from the layer file, the 5 color bands with
// their numbers, the words for each end, and how many cells fall in each band in the year shown.
// Every number is read from the file: the scale runs from the lowest to the highest value in it.

import { type ParsedLayer, formatValue, indexRange, yearSpan, yearStats } from "@/components/map/layerModel";
import { useT } from "@/lib/i18n/client";

const BAR_MAX_PX = 26;

/** "Summer water stress (rain minus crop water use)" -> the name, and the bracketed part on its own line. */
function splitTitle(title: string): { main: string; note: string | null } {
  const at = title.indexOf(" (");
  if (at <= 0 || !title.endsWith(")")) return { main: title, note: null };
  return { main: title.slice(0, at), note: title.slice(at + 1) };
}

export function LayerLegend({ layer, yearIndex }: { layer: ParsedLayer; yearIndex: number }) {
  const t = useT();
  const stats = yearStats(layer, yearIndex);
  const year = layer.years[yearIndex];
  const count = layer.steps.length;
  const { main: titleMain, note: titleNote } = splitTitle(layer.title);
  // A unit written "index 0–1" is a score on that scale; any other unit is shown as the file gives it.
  const range = indexRange(layer.unit);
  const scaleLine = range
    ? t("map.legend.score", { lo: range.lo, hi: range.hi })
    : layer.unit
      ? t("map.legend.unit", { unit: layer.unit })
      : t("map.legend.noUnit");
  const peak = stats ? Math.max(1, ...stats.counts) : 1;
  const edges = layer.edges;
  // Cells drawn hatched on the map: no number that year (every cell, when none has one).
  const noData = layer.cells.length - (stats ? stats.valid : 0);
  // The two ends of the break-point row are pinned to the edges and about 59 px is all each step gets.
  // Labels of 5 or more characters would touch, so then the two break points beside the ends go.
  const crowded = edges !== null && edges.length > 4 && edges.some((edge) => formatValue(layer, edge).length > 4);

  return (
    <div>
      <h3 className="text-h4">
        {titleMain}
        {titleNote ? <span className="block text-small font-normal text-muted">{titleNote}</span> : null}
      </h3>
      <p className="mt-1 text-caption leading-snug text-muted">{scaleLine}</p>

      <p className="mt-3.5 text-caption leading-snug text-muted">
        {t("map.legend.howMany1")} <span className="figure">{layer.cellKm}</span> {t("map.legend.howMany2")} <span className="figure">{year}</span>
      </p>
      <ol className="mt-1.5 grid gap-x-0.5" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
        {layer.steps.map((step, i) => {
          const cells = stats ? stats.counts[i] : 0;
          return (
            <li key={step.label} className="flex min-w-0 flex-col">
              <span aria-hidden="true" className="flex h-11 flex-col items-center justify-end">
                <span className="figure text-caption leading-none text-loam-2">{cells}</span>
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
                <span aria-hidden="true" className="figure mt-1.5 text-center text-small leading-none text-loam-2">
                  {step.label}
                </span>
              )}
              <span className="sr-only">
                {t(cells === 1 ? "map.legend.band.one" : "map.legend.band.other", {
                  label: step.label,
                  unit: layer.unit && !range ? ` ${layer.unit}` : "",
                  count: cells,
                  year: String(year),
                })}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Continuous layers: the number where each step starts, under the joins. */}
      {edges ? (
        <div aria-hidden="true" className="figure relative mt-1.5 h-4 text-caption leading-none text-loam-2">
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

      <div className="mt-2.5 flex justify-between gap-3 text-caption leading-snug text-loam-2">
        <span>{layer.legendLow ?? t("map.legend.lower")}</span>
        <span className="text-right">{layer.legendHigh ?? t("map.legend.higher")}</span>
      </div>

      {/* Key for the hatched cells the map draws where a cell has no number that year. */}
      {noData > 0 ? (
        <p className="mt-2.5 flex items-center gap-2 text-small leading-snug text-loam-2">
          <span aria-hidden="true" className="fill-bare-hatch h-3.5 w-6 shrink-0 rounded-[3px] border border-loam/10" />
          <span>
            {t("map.legend.noData")} <span className="figure">{noData}</span> {t(noData === 1 ? "map.legend.cellsIn.one" : "map.legend.cellsIn.other")} <span className="figure">{year}</span>
          </span>
        </p>
      ) : null}

      <p className="mt-3 border-t border-line pt-3 text-caption leading-snug text-loam-2">
        {stats ? (
          stats.min === stats.max ? (
            <>
              {t("map.legend.in")} <span className="figure">{year}</span> {t("map.legend.every")} <span className="figure">{formatValue(layer, stats.min)}</span>.{" "}
            </>
          ) : (
            <>
              {t("map.legend.in")} <span className="figure">{year}</span> {t("map.legend.run")} <span className="figure">{formatValue(layer, stats.min)}</span> {t("map.legend.to")}{" "}
              <span className="figure">{formatValue(layer, stats.max)}</span>.{" "}
            </>
          )
        ) : (
          <>
            {t("map.legend.none")} <span className="figure">{year}</span>.{" "}
          </>
        )}
        {layer.years.length > 1 ? (
          <>
            {t("map.legend.cover")} <span className="figure">{yearSpan(layer.years)}</span>{t("map.legend.from")} <span className="figure">{formatValue(layer, layer.min)}</span> {t("map.legend.to")}{" "}
            <span className="figure">{formatValue(layer, layer.max)}</span>.
          </>
        ) : null}
      </p>
    </div>
  );
}
