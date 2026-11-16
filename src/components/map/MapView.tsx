"use client";

// Map and what-ifs (?view=map). Two maps share this view:
//
//  - A field inside the six Charlotte-area counties gets the layer map: the map on the left; the
//    layer switcher, year slider, legend and the what-if picker in a controls column on the right.
//    Everything is drawn from data/maps/*.json (0.1 degree grids), offline, with hand-built SVG.
//  - Any other field (a live field anywhere on Earth, or the frozen Honduras field) gets
//    LocalMap: NASA satellite pictures around the point, because those grids do not reach it.
//
// The layer files carry no per-scenario values, so the grid always shows the years on file ("measured
// years" once the data is real, not sample). When a what-if is active, a banner says so and links to
// Compare, where the scenario does change scores.

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useId, useMemo, useState, type ReactNode } from "react";

import { LayerLegend } from "@/components/map/LayerLegend";
import { isOnMap, LayerMap, type LinkedMapPoint } from "@/components/map/LayerMap";
import { LayerSwitcher, type LayerStatus } from "@/components/map/LayerSwitcher";
import {
  cellAt,
  cellSizeInWords,
  parseLayer,
  yearSpan,
  type ParsedLayer,
} from "@/components/map/layerModel";
import { DOCUMENTED_SOURCES } from "@/components/map/layerSources";
import { LocalMap } from "@/components/map/LocalMap";
import { MapHeader } from "@/components/map/MapHeader";
import { ScenarioPicker } from "@/components/map/ScenarioPicker";
import { YearSlider } from "@/components/map/YearSlider";
import { buttonClass } from "@/components/shared/Button";
import { Card } from "@/components/shared/Card";
import { Chip } from "@/components/shared/Chip";
import { fieldInfo } from "@/components/shared/fieldMeta";
import { Icon } from "@/components/shared/Icon";
import { fieldHref } from "@/components/shared/nav";
import { isBaseline, scenarioFromParam, scenarioText } from "@/components/shared/scenarios";
import { EmptyState } from "@/components/shared/States";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import type { LoadedField, LoadedMapLayer } from "@/lib/content";
import { useLocale, useT } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/locales";
import type { MessageKey } from "@/lib/i18n/translate";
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

function prepare(layers: MapViewProps["layers"], locale: Locale): Record<MapLayerId, Prepared> {
  const out = {} as Record<MapLayerId, Prepared>;
  for (const id of MAP_LAYERS) {
    const raw = layers[id];
    if (!raw) {
      out[id] = { status: "missing" };
      continue;
    }
    const parsed = parseLayer(id, raw, locale);
    out[id] = parsed.ok ? { status: "ready", layer: parsed.layer } : { status: "unreadable", reason: parsed.reason };
  }
  return out;
}

/** The six-county layer map for a field inside the counties; satellite pictures for a field anywhere else. */
export function MapView(props: MapViewProps) {
  const info = fieldInfo(props.field, useLocale());
  if (!info.inSixCounties) return <LocalMap field={props.field} info={info} glossary={props.glossary} />;
  return <SixCountyMap {...props} />;
}

function SixCountyMap({ field, fields, layers, glossary }: MapViewProps) {
  const t = useT();
  const locale = useLocale();
  const scenario = scenarioFromParam(useSearchParams().get("scenario"));
  const [layerId, setLayerId] = useState<MapLayerId>("water-stress");
  // The year is kept as a number, so changing layer keeps the same year where the new file has it.
  const [pickedYear, setPickedYear] = useState<number | null>(null);

  const headingId = useId();
  const layerHeadingId = useId();
  const mapTitleId = useId();
  const noteId = useId();

  const prepared = useMemo(() => prepare(layers, locale), [layers, locale]);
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
      <MapHeader id={headingId} title={t("map.title")}>
        {t("map.lede")}
      </MapHeader>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 md:mt-8 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Left: the map. It stays in view (below the 64 px header) while the taller right column scrolls. */}
        <div className="min-w-0 self-start xl:sticky xl:top-20">
          <div aria-live="polite">
            {showScenario ? (
              <div className="mb-4 rounded-card border border-sage bg-teal-soft px-5 py-4">
                <p className="text-h4">
                  {scenarioText(scenario, locale).showing}
                  {scenario.detail ? `: ${scenarioText(scenario, locale).detail}` : ""}
                </p>
                <p className="mt-1 text-small text-loam">
                  {layer ? (
                    <>
                      {t("map.banner.showsBefore")} {layer.mock ? t("map.banner.onFile") : t("map.banner.measured")}, <span className="figure">{yearSpan(layer.years)}</span>{t("map.banner.showsAfter")}
                    </>
                  ) : (
                    `${t("map.banner.showsBefore")} ${allMeasured ? t("map.banner.measured") : t("map.banner.onFile")}${t("map.banner.showsAfter")}`
                  )}{" "}
                  {t("map.banner.scores")}
                </p>
                <Link href={fieldHref(field.id, { view: "compare", scenario: scenario.key })} className={buttonClass("primary", "md", "mt-3")}>
                  {t("map.compare")}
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

        {/* Right: one controls card (layer, year, legend, meaning), then the what-ifs. */}
        <div className="flex flex-col gap-4">
          <Card padded={false} className="divide-y divide-line">
            <section aria-labelledby={layerHeadingId} className="px-5 py-4">
              <h3 id={layerHeadingId} className="text-h4">
                {t("map.layerHeading")}
              </h3>
              <div className="mt-3">
                <LayerSwitcher value={layerId} onChange={setLayerId} status={status} labelledBy={layerHeadingId} />
              </div>
            </section>

            {layer ? (
              <>
                <div className="px-5 py-4">
                  <YearSlider years={layer.years} index={yearIndex} onChange={(i) => setPickedYear(layer.years[i] ?? null)} changesOverTime={layer.changesOverTime} />
                </div>
                <div className="px-5 py-4">
                  <LayerLegend layer={layer} yearIndex={yearIndex} />
                </div>
                {glossary ? (
                  <div className="px-5 py-4">
                    <WhatDoesThisMean glossary={glossary} glossaryKey={GLOSSARY_KEY[layerId]} />
                  </div>
                ) : null}
              </>
            ) : null}
          </Card>

          <Card padded={false} className="px-5 py-4">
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
  const t = useT();
  const year = layer.years[yearIndex];
  const onMap = isOnMap(field.lat, field.lon);
  const othersOnMap = others.some((o) => isOnMap(o.lat, o.lon));

  return (
    <Card padded={false} className="overflow-hidden">
      {/* On a phone the placeholder tag sits under the title block, not beside it: the tag does not wrap, so beside it the title would be squeezed to a word a line. */}
      <div className="flex flex-col items-start gap-3 px-5 pt-4 pb-3.5 sm:flex-row sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <h3 id={titleId} className="text-h3">
            {t("map.panel.title", { layer: t(`map.layer.${layer.id}`) })} <span className="tabular-nums">{year}</span>
          </h3>
          <p className="mt-1 text-small text-loam-2">{layer.title}</p>
        </div>
        {layer.mock ? (
          <Chip tone="wheat" icon="info">
            {t("map.panel.mock")}
          </Chip>
        ) : null}
      </div>

      <LayerMap layer={layer} yearIndex={yearIndex} field={field} others={others} fieldCell={fieldCell} titleId={titleId} noteId={noteId} />

      <div className="px-5 pt-3.5 pb-4">
        <p id={noteId} className="text-small text-loam-2">
          {t("map.panel.cells1")} <span className="figure">{layer.cellKm}</span> {t("map.panel.cells2")}
        </p>
        <p className="mt-1 text-caption text-muted">{t("map.panel.howTo")}</p>
        {onMap || othersOnMap ? (
          <p className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-caption text-loam-2">
            {onMap ? (
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="size-3.5 rounded-full border-[3px] border-paper bg-teal ring-1 ring-loam/30" />
                {t("map.yourField")}
              </span>
            ) : null}
            {othersOnMap ? (
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="size-3.5 rounded-full border-[3px] border-paper bg-loam-2 ring-1 ring-loam/30" />
                {t("map.panel.others")}
              </span>
            ) : null}
          </p>
        ) : null}
        {!onMap ? <p className="mt-1 text-caption text-muted">{t("map.panel.outside")}</p> : null}
        {onMap && !fieldCell ? (
          <p className="mt-1 text-caption text-muted">{t("map.panel.noCell")}</p>
        ) : null}
      </div>
    </Card>
  );
}

/** A layer with no file, or one we cannot read: say which, and why. */
function MissingLayer({ id, prepared, titleId }: { id: MapLayerId; prepared: Prepared; titleId: string }) {
  const t = useT();
  const words = t(`map.layerIn.${id}`);
  return (
    <Card className="min-h-[320px]">
      <h3 id={titleId} className="sr-only">
        {t(`map.layer.${id}`)}
      </h3>
      <EmptyState title={t("map.missing.title", { layer: words })}>
        {prepared.status === "unreadable" ? (
          <>{t("map.missing.unreadable", { layer: words, reason: prepared.reason })}</>
        ) : (
          <>{t("map.missing.none", { layer: words })}</>
        )}
      </EmptyState>
    </Card>
  );
}

/**
 * Plain names for the datasets a placeholder layer is meant to be built from. Same order as
 * DOCUMENTED_SOURCES[id].sources, which gives each name its link (see layerSources.ts).
 */
const BUILT_FROM: Record<MapLayerId, readonly MessageKey[]> = {
  "water-stress": ["map.built.imerg"],
  erosion: ["map.built.srtm", "map.built.ssurgo", "map.built.imerg"],
  frost: ["map.built.power"],
  "bare-months": ["map.built.modis"],
};

/** "a", "a and b", "a, b, and c". */
function joinNames(parts: readonly ReactNode[], and2: string, andLast: string): ReactNode[] {
  return parts.flatMap((part, i) => {
    const last = i === parts.length - 1;
    const sep = i === 0 ? "" : last ? (parts.length === 2 ? and2 : andLast) : ", ";
    return sep ? [sep, part] : [part];
  });
}

/** Under a placeholder layer: not a measurement, and what it is meant to come from. */
function MockLayerNote({ id }: { id: MapLayerId }) {
  const t = useT();
  const names = BUILT_FROM[id].map((key) => t(key));
  const sources = DOCUMENTED_SOURCES[id].sources;
  const parts = names.map((name, i) => {
    const url = sources[i]?.url;
    return url ? (
      <a
        key={name}
        href={url}
        target="_blank"
        rel="noreferrer"
        className="rounded-sm text-muted underline decoration-line underline-offset-[3px] hover:text-teal hover:decoration-teal"
      >
        {name}
      </a>
    ) : (
      <span key={name}>{name}</span>
    );
  });
  return (
    <p className="mt-3 text-caption text-muted">
      {t("map.mock.before")} {joinNames(parts, t("map.join.and2"), t("map.join.andLast"))}{t("map.mock.after")}
    </p>
  );
}

/**
 * Sources under the map. The layer files carry none, so these are the datasets the project's own
 * documents tie to each layer (see layerSources.ts); the cell size and years come from the file.
 */
function LayerSource({ layer }: { layer: ParsedLayer }) {
  const t = useT();
  const locale = useLocale();
  const documented = DOCUMENTED_SOURCES[layer.id];
  // Placeholder numbers are not a NASA measurement, so no "Source:" line, no years and no cell size:
  // say they are illustrative and name the dataset the layer is meant to be built from.
  if (layer.mock) return <MockLayerNote id={layer.id} />;
  const own = layer.sources;
  const sources = own ?? documented.sources;
  const grid = t("map.source.grid", { cells: cellSizeInWords(layer, locale), years: yearSpan(layer.years) });

  if (sources.length === 0) {
    return <p className="mt-3 text-caption text-muted">{t("map.source.none")} {grid}</p>;
  }
  const note = [grid, own || !documented.gap ? null : t(documented.gap)].filter(Boolean).join(" ");
  return (
    <div className="mt-3">
      <SourceCaption sources={sources} note={note} />
      {own ? null : (
        <p className="mt-1 text-caption text-muted">{t("map.source.documented")}</p>
      )}
    </div>
  );
}
