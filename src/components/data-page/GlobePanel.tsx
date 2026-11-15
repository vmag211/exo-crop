// The interactive globe on /data, in a fixed 460 px square, with a caption that says what the dots
// mean. It sits on the dark teal band at the top of the page, so the caption and links are white.
// The globe itself is built elsewhere (@/components/globe/Globe); this only places it.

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
  const labels = markers.map((m) => m.label);
  return (
    <figure className="mx-auto w-full max-w-[460px]">
      <div className="rounded-[22px] border border-paper/15 bg-paper/5 p-2 shadow-lift">
        <div className="aspect-square w-full overflow-hidden rounded-card bg-paper">
          <Globe className="size-full" markers={markers} focus={focus} />
        </div>
      </div>
      <figcaption className="mt-4 text-caption text-on-dark-muted">
        <p>
          Drag to turn the globe.
          {labels.length > 0
            ? ` Dots mark where the example fields are: ${labels.length > 1 ? `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}` : labels[0]}.`
            : ""}
        </p>
        <p className="mt-1.5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          {credit ? (
            <span>
              Earth image:{" "}
              <ExternalLink href={credit.url} tone="inverse" className="text-on-dark-muted">
                {credit.text}
              </ExternalLink>
            </span>
          ) : null}
          <Link
            href="/honduras"
            className="inline-flex items-center gap-1 rounded-sm font-medium text-paper underline decoration-paper/40 underline-offset-[3px] hover:decoration-paper"
          >
            Sample case: Honduras
            <Icon name="arrowRight" size={16} />
          </Link>
        </p>
      </figcaption>
    </figure>
  );
}
