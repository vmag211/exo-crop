"use client";

// Map and what-ifs (?view=map): the six-county layer map on the left; layer switcher, year slider,
// legend and the what-if picker in a right column. Everything is drawn from data/maps/*.json
// (0.1 degree grids), offline, with hand-built SVG.
//
// The layer files carry no per-scenario values, so the grid always shows the years on file ("measured
// years" once the data is real, not sample). When a what-if is active, a banner says so and links to
// Compare, where the scenario does change scores.

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useId, useMemo, useState } from "react";

import { LayerLegend } from "@/components/map/LayerLegend";
import { isOnMap, LayerMap, type LinkedMapPoint } from "@/components/map/LayerMap";
import { LayerSwitcher, type LayerStatus } from "@/components/map/LayerSwitcher";
import {
  cellAt,
  cellSizeInWords,
  LAYER_IN_WORDS,
  LAYER_LABEL,
  parseLayer,
  yearSpan,
  type ParsedLayer,
} from "@/components/map/layerModel";
import { DOCUMENTED_SOURCES } from "@/components/map/layerSources";
import { ScenarioPicker } from "@/components/map/ScenarioPicker";
import { YearSlider } from "@/components/map/YearSlider";
import { buttonClass } from "@/components/shared/Button";
import { Card } from "@/components/shared/Card";
import { Icon } from "@/components/shared/Icon";
import { fieldHref } from "@/components/shared/nav";
import { isBaseline, scenarioFromParam } from "@/components/shared/scenarios";
import { EmptyState } from "@/components/shared/States";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import type { LoadedField, LoadedMapLayer } from "@/lib/content";
import { MAP_LAYERS, type FieldIndex, type Glossary, type MapLayerId } from "@/lib/types";

/** `fields`: the demo fields (clicking one opens its story). `layers`: data/maps/*.json by id. */
export type MapViewProps = {
  field: LoadedField;
  fields: FieldIndex;
  layers: Partial<Record<MapLayerId, LoadedMapLayer>>;
  /** data/glossary.json; when given, each layer gets a "What does this mean?" line. */
  glossary?: Glossary;
};

/** Which glossary entry explains each layer. */
const GLOSSARY_KEY: Record<MapLayerId, string> = {
  "water-stress": "water-balance",
  erosion: "erosion-risk",
  frost: "frost-risk",
  "bare-months": "ndvi",
};

type Prepared = { status: "ready"; layer: ParsedLayer } | { status: "missing" } | { status: "unreadable"; reason: string };

function prepare(layers: MapViewProps["layers"]): Record<MapLayerId, Prepared> {
  const out = {} as Record<MapLayerId, Prepared>;
  for (const id of MAP_LAYERS) {
    const raw = layers[id];
    if (!raw) {
      out[id] = { status: "missing" };
      continue;
    }
    const parsed = parseLayer(id, raw);
    out[id] = parsed.ok ? { status: "ready", layer: parsed.layer } : { status: "unreadable", reason: parsed.reason };
  }
  return out;
}

export function MapView({ field, fields, layers, glossary }: MapViewProps) {
  const scenario = scenarioFromParam(useSearchParams().get("scenario"));
  const [layerId, setLayerId] = useState<MapLayerId>("water-stress");
  // The year is kept as a number, so changing layer keeps the same year where the new file has it.
  const [pickedYear, setPickedYear] = useState<number | null>(null);

  const headingId = useId();
  const layerHeadingId = useId();
  const mapTitleId = useId();
  const noteId = useId();

  const prepared = useMemo(() => prepare(layers), [layers]);
  const status = useMemo(() => {
    const s = {} as Record<MapLayerId, LayerStatus>;
    for (const id of MAP_LAYERS) s[id] = prepared[id].status === "ready" ? "ready" : prepared[id].status;
    return s;
  }, [prepared]);

  const active = prepared[layerId];
  const layer = active.status === "ready" ? active.layer : null;

  const yearIndex = useMemo(() => {
    if (!layer) return 0;
    const at = pickedYear === null ? -1 : layer.years.indexOf(pickedYear);
    return at >= 0 ? at : layer.years.length - 1;
  }, [layer, pickedYear]);

  const fieldCell = useMemo(() => (layer ? cellAt(layer, field.lat, field.lon) : null), [layer, field.lat, field.lon]);
  const others = useMemo<LinkedMapPoint[]>(
    () =>
      fields
        .filter((f) => f.id !== field.id)
        .map((f) => ({ id: f.id, name: f.name, lat: f.lat, lon: f.lon, href: fieldHref(f.id, { scenario: scenario.key }) })),
    [fields, field.id, scenario.key],
  );
  const point = useMemo(() => ({ id: field.id, name: field.name, lat: field.lat, lon: field.lon }), [field.id, field.name, field.lat, field.lon]);

  const showScenario = !isBaseline(scenario);
  // With no layer drawn, say "measured" only when every layer we do have is real data, not samples.
  const allMeasured = useMemo(() => {
    const ready = MAP_LAYERS.map((id) => prepared[id]).filter((p): p is Extract<Prepared, { status: "ready" }> => p.status === "ready");
    return ready.length > 0 && ready.every((p) => !p.layer.mock);
  }, [prepared]);

  return (
    <section aria-labelledby={headingId}>
      <header className="max-w-[640px]">
        <h2 id={headingId} className="font-display text-[32px] font-semibold leading-tight tracking-tight">
          Map and what-ifs
        </h2>
        <p className="mt-2 text-[17px] leading-snug text-loam-2">
          Six counties around Charlotte, one layer at a time. Choose a layer, slide through the years, and find your field.
        </p>
      </header>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)_320px] items-start gap-6">
        {/* Left: the map. */}
        <div className="min-w-0">
          <div aria-live="polite">
            {showScenario ? (
              <div className="mb-4 rounded-control border border-sage bg-sage-soft px-5 py-4">
                <p className="font-display text-[18px] font-semibold leading-snug tracking-tight">
                  {scenario.showing}
                  {scenario.detail ? `: ${scenario.detail}` : ""}
                </p>
                <p className="mt-1 text-[15px] leading-snug text-loam">
                  {layer ? (
                    <>
                      The map shows {layer.mock ? "the years on file" : "measured years"}, <span className="figure">{yearSpan(layer.years)}</span>, not this what-if: the map has no
                      what-if values yet.
                    </>
                  ) : (
                    `The map shows ${allMeasured ? "measured years" : "the years on file"}, not this what-if: the map has no what-if values yet.`
                  )}{" "}
                  Your rotation scores are where it shows up.
                </p>
                {/* text-paper! (important) works around the unlayered `a { color }` rule in globals.css, which
                    would otherwise paint this label green on the green button. */}
                <Link href={fieldHref(field.id, { view: "compare", scenario: scenario.key })} className={buttonClass("primary", "md", "mt-3 text-paper!")}>
                  See how the rotations compare
                  <Icon name="arrowRight" />
                </Link>
              </div>
            ) : null}
          </div>

          {layer ? (
            <LayerPanel
              layer={layer}
              yearIndex={yearIndex}
              field={point}
              others={others}
              fieldCell={fieldCell}
              titleId={mapTitleId}
              noteId={noteId}
            />
          ) : (
            <MissingLayer id={layerId} prepared={active} titleId={mapTitleId} />
          )}

          {layer ? <LayerSource layer={layer} /> : null}
        </div>

        {/* Right: controls, legend, what-ifs. */}
        <div className="flex flex-col gap-3">
          <section aria-labelledby={layerHeadingId}>
            <h3 id={layerHeadingId} className="mb-2 font-display text-[17px] font-semibold tracking-tight">
              Layer
            </h3>
            <LayerSwitcher value={layerId} onChange={setLayerId} status={status} labelledBy={layerHeadingId} />
          </section>

          {layer ? (
            <>
              <YearSlider years={layer.years} index={yearIndex} onChange={(i) => setPickedYear(layer.years[i] ?? null)} changesOverTime={layer.changesOverTime} />
              <LayerLegend layer={layer} yearIndex={yearIndex} />
              {glossary ? <WhatDoesThisMean glossary={glossary} glossaryKey={GLOSSARY_KEY[layerId]} /> : null}
            </>
          ) : null}

          <Card padded={false} className="mt-1 px-4 py-4">
            <h3 className="font-display text-[17px] font-semibold tracking-tight">What if the weather shifts?</h3>
            <p className="mt-1 mb-3 text-[14px] leading-snug text-loam-2">
              Pick a future. It carries into how the rotations compare for your field.
            </p>
            <ScenarioPicker fieldId={field.id} activeKey={scenario.key} />
          </Card>
        </div>
      </div>
    </section>
  );
}

function LayerPanel({
  layer,
  yearIndex,
  field,
  others,
  fieldCell,
  titleId,
  noteId,
}: {
  layer: ParsedLayer;
  yearIndex: number;
  field: { id: string; name: string; lat: number; lon: number };
  others: readonly LinkedMapPoint[];
  fieldCell: ReturnType<typeof cellAt>;
  titleId: string;
  noteId: string;
}) {
  const year = layer.years[yearIndex];
  const onMap = isOnMap(field.lat, field.lon);

  return (
    <Card padded={false} className="overflow-hidden">
      <div className="flex items-start justify-between gap-4 px-5 pt-4 pb-3.5">
        <div className="min-w-0">
          <h3 id={titleId} className="font-display text-[22px] font-semibold leading-tight tracking-tight">
            {LAYER_LABEL[layer.id]} in <span className="figure text-[21px] font-medium">{year}</span>
          </h3>
          <p className="mt-1 text-[14px] leading-snug text-loam-2">{layer.title}</p>
        </div>
        {layer.mock ? (
          <span className="mt-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-oat px-3 py-1 text-[13px] font-medium leading-none text-loam-2">
            <Icon name="info" size={16} />
            Sample data
          </span>
        ) : null}
      </div>

      <LayerMap layer={layer} yearIndex={yearIndex} field={field} others={others} fieldCell={fieldCell} titleId={titleId} noteId={noteId} />

      <div className="px-5 pt-3 pb-4">
        <p id={noteId} className="text-[14px] leading-snug text-loam-2">
          About <span className="figure">{layer.cellKm}</span> km cells: satellites see kilometres, not your fence line.
        </p>
        <p className="mt-1 text-[13px] leading-snug text-muted">Point at a square, or tab to the map and use the arrow keys, to read its value.</p>
        {layer.mock ? (
          <p className="mt-1 text-[13px] leading-snug text-muted">These values are samples while the satellite results are added, not measurements.</p>
        ) : null}
        {!onMap ? <p className="mt-1 text-[13px] leading-snug text-muted">Your field lies outside these six counties, so it is not marked.</p> : null}
        {onMap && !fieldCell ? (
          <p className="mt-1 text-[13px] leading-snug text-muted">No grid cell covers your field, so no value is outlined for it.</p>
        ) : null}
      </div>
    </Card>
  );
}

/** A layer with no file, or one we cannot read: say which, and why. */
function MissingLayer({ id, prepared, titleId }: { id: MapLayerId; prepared: Prepared; titleId: string }) {
  return (
    <Card className="min-h-[320px]">
      <h3 id={titleId} className="sr-only">
        {LAYER_LABEL[id]}
      </h3>
      <EmptyState title={`Not enough data for ${LAYER_IN_WORDS[id]}`}>
        {prepared.status === "unreadable" ? (
          <>We could not use the {LAYER_IN_WORDS[id]} map data: {prepared.reason}. Choose another layer.</>
        ) : (
          <>We do not have map data for {LAYER_IN_WORDS[id]} yet, so there is nothing to draw. Choose another layer.</>
        )}
      </EmptyState>
    </Card>
  );
}

/**
 * Sources under the map. The layer files carry none, so these are the datasets the project's own
 * documents tie to each layer (see layerSources.ts); the cell size and years come from the file.
 */
function LayerSource({ layer }: { layer: ParsedLayer }) {
  const documented = DOCUMENTED_SOURCES[layer.id];
  const own = layer.sources;
  const sources = own ?? documented.sources;
  const grid = `The grid is ${cellSizeInWords(layer)}, ${yearSpan(layer.years)}.`;

  if (sources.length === 0) {
    return <p className="mt-3 text-[13px] leading-snug text-muted">Source not recorded in the layer file. {grid}</p>;
  }
  const note = [grid, own ? null : documented.gap].filter(Boolean).join(" ");
  return (
    <div className="mt-3">
      <SourceCaption sources={sources} note={note} />
      {own ? null : (
        <p className="mt-1 text-[13px] leading-snug text-muted">The map data does not list its sources; these are the datasets documented for this layer.</p>
      )}
    </div>
  );
}
