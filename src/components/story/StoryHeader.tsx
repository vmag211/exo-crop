// Top of the field story, set like the masthead of a field report: an eyebrow, the field's name,
// one sentence on what is grown now, then a ruled row of facts (place, size, soil). Names are set in
// Geist; only the numbers (coordinates, size) are in Geist Mono.
// A live field carries its tag and the date it was read; a sample field says plainly that its
// figures are placeholders. Facts the field file does not carry are left out quietly: the Field type
// has no soil or summary key, so the soil description is read from the erosion finding and the
// sentence from the current strategy.

import type { ReactNode } from "react";

import { fetchedOn, fieldInfo } from "@/components/shared/fieldMeta";
import { FieldTag } from "@/components/shared/FieldTag";
import { formatCoordinates } from "@/components/shared/format";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { formatArea } from "@/components/shared/units";
import { currentStrategy, soilDescription } from "@/components/story/story-data";
import type { LoadedField } from "@/lib/content";
import { getLocale } from "@/lib/i18n/server";
import { makeT } from "@/lib/i18n/translate";

function Fact({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <dt className="eyebrow [--eyebrow-color:var(--color-muted)]">{label}</dt>
      <dd className="mt-2">{children}</dd>
    </div>
  );
}

export async function StoryHeader({ field, titleId }: { field: LoadedField; titleId: string }) {
  const locale = await getLocale();
  const t = makeT(locale);
  const info = fieldInfo(field, locale);
  const coordinates = formatCoordinates(field.lat, field.lon, locale);
  const area = formatArea(field.acres, info.units, locale);
  const soil = soilDescription(field);
  const summary = currentStrategy(field)?.summary?.trim();
  const readOn = info.live ? fetchedOn(info, locale) : null;
  // The place falls back to the coordinates when nothing else is known: do not print them twice.
  const placeIsCoordinates = coordinates !== null && info.place === coordinates;

  return (
    <header>
      <div className="flex min-h-7 flex-wrap items-center gap-x-4 gap-y-2">
        <p className="eyebrow">{t("story.header.eyebrow")}</p>
        <FieldTag info={info} />
        {readOn ? <p className="figure text-caption text-muted">{t("story.header.readOn", { date: readOn })}</p> : null}
      </div>

      <h1 id={titleId} className="mt-4 text-h1">
        {field.name}
      </h1>
      {summary ? <p className="mt-4 max-w-[62ch] text-lede text-loam-2">{summary}</p> : null}

      {info.sample ? (
        <p className="mt-4 max-w-[62ch] text-caption text-muted">
          {t("story.header.sampleNote")}
        </p>
      ) : null}
      {info.coarse ? (
        <p className="mt-2 max-w-[62ch] text-caption text-muted">
          {t("story.header.coarseNote")}
        </p>
      ) : null}

      <dl className="mt-8 flex gap-10 border-t border-loam pt-5 text-[15px]">
        <Fact label={t("story.header.place")} className="shrink-0">
          <span className="block font-medium text-loam">{info.place}</span>
          <span className="mt-1 block text-[13px] text-muted">{info.regionLabel}</span>
          {coordinates && !placeIsCoordinates ? <span className="figure mt-1 block text-[13px] text-muted">{coordinates}</span> : null}
        </Fact>
        {area ? (
          <Fact label={t("story.header.size")} className="shrink-0">
            <span className="figure block font-medium text-loam">{area}</span>
          </Fact>
        ) : null}
        {soil ? (
          <Fact label={t("story.header.soil")} className="flex-1">
            <span className="block max-w-[52ch] font-medium text-loam">{soil.text}</span>
            <SourceCaption
              sources={soil.sources}
              note={soil.sources.length === 0 ? t("story.header.soilNote") : undefined}
              className="mt-1.5"
            />
          </Fact>
        ) : null}
      </dl>
    </header>
  );
}
