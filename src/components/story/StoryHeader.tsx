// Top of the field story, set like the head of a field report: the field's name, one sentence on
// what is grown now, then a ruled row of facts (county, size, soil).
// The Field type has no soil or summary key: the soil description is read from the erosion
// finding and the sentence from the current strategy. Either is left out quietly when absent.

import { formatAcres } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { currentStrategy, formatCoordinates, soilDescription } from "@/components/story/story-data";
import type { LoadedField } from "@/lib/content";

export function StoryHeader({ field, titleId }: { field: LoadedField; titleId: string }) {
  const acres = formatAcres(field.acres);
  const county = typeof field.county === "string" ? field.county.trim() : "";
  const coordinates = formatCoordinates(field.lat, field.lon);
  const soil = soilDescription(field);
  const summary = currentStrategy(field)?.summary?.trim();
  const hasFacts = Boolean(county || coordinates || acres || soil);

  return (
    <header>
      <div className="flex min-h-7 items-center justify-between gap-6">
        <p className="text-[15px] font-medium text-field-green">Field story</p>
        {field._meta?.mock === true ? (
          <p className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-line bg-paper py-1 ps-2.5 pe-3 text-[13px] leading-tight text-loam-2">
            <Icon name="info" size={16} className="text-muted" />
            Sample data: placeholder figures, not yet measured for this field.
          </p>
        ) : null}
      </div>

      <h1 id={titleId} className="mt-2 text-[40px]">
        {field.name}
      </h1>
      {summary ? <p className="mt-3 max-w-[60ch] text-xl leading-snug text-loam-2">{summary}</p> : null}

      {hasFacts ? (
        <dl className="mt-7 flex border-t border-loam pt-5 [&>div+div]:ml-8 [&>div+div]:border-l [&>div+div]:border-line [&>div+div]:pl-8">
          {county || coordinates ? (
            <div className="shrink-0">
              <dt className="text-[13px] text-muted">{county ? "County" : "Location"}</dt>
              {county ? <dd className="mt-1 font-medium">{county}</dd> : null}
              {coordinates ? (
                <dd className={`figure text-[13px] ${county ? "mt-1 text-muted" : "mt-1.5 text-loam"}`}>{coordinates}</dd>
              ) : null}
            </div>
          ) : null}
          {acres ? (
            <div className="shrink-0">
              <dt className="text-[13px] text-muted">Size</dt>
              <dd className="figure mt-1 font-medium">{acres}</dd>
            </div>
          ) : null}
          {soil ? (
            <div className="min-w-0 flex-1">
              <dt className="text-[13px] text-muted">Soil</dt>
              <dd className="mt-1 max-w-[52ch] font-medium">{soil.text}</dd>
              <dd className="mt-1">
                <SourceCaption sources={soil.sources} note={soil.sources.length === 0 ? "From the erosion finding below, which lists its sources." : undefined} />
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}
    </header>
  );
}
