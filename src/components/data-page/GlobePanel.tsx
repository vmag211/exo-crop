// The interactive globe on /data, in a fixed 480 px square, with a caption that says what the dots
// mean. The globe itself is built elsewhere (@/components/globe/Globe); this only places it.

import Link from "next/link";

import { ExternalLink } from "@/components/data-page/DatasetList";
import { Globe, type GlobeProps } from "@/components/globe/Globe";
import { Icon } from "@/components/shared/Icon";

type Marker = NonNullable<GlobeProps["markers"]>[number];

export function GlobePanel({
  markers,
  credit,
}: {
  markers: Marker[];
  /** The Blue Marble credit link, when the dataset list has it. */
  credit?: { text: string; url: string };
}) {
  const focus = markers[0] ? { lat: markers[0].lat, lon: markers[0].lon } : undefined;
  return (
    <figure className="w-[480px]">
      <div className="aspect-square w-full overflow-hidden rounded-card border border-line bg-paper shadow-card">
        <Globe className="size-full" markers={markers} focus={focus} />
      </div>
      <figcaption className="mt-3 text-[14px] leading-[1.45] text-muted">
        <p>
          Drag to turn the globe.
          {markers.length > 0 ? ` Dots mark where Exo Crop works: ${markers.map((m) => m.label).join(" and ")}.` : ""}
        </p>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          {credit ? (
            <span>
              Earth image:{" "}
              <ExternalLink href={credit.url} className="text-muted">
                {credit.text}
              </ExternalLink>
            </span>
          ) : null}
          <Link
            href="/honduras"
            className="inline-flex items-center gap-1 rounded-sm font-medium text-field-green underline decoration-field-green/40 underline-offset-[3px] hover:decoration-field-green"
          >
            Where it goes next: Honduras
            <Icon name="arrowRight" size={16} />
          </Link>
        </p>
      </figcaption>
    </figure>
  );
}
