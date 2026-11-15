// The top of /honduras: a full-bleed deep-teal section with white text. Eyebrow, the headline, one
// sentence on what the page shows, two buttons, a framed picture on the right (a saved NASA
// true-colour image when public/showcase/choluteca-truecolor.jpg exists, else the inline locator)
// and a facts row of mono figures read from the field file.
// Async server component: it checks for the picture once, behind "use cache". No network.

import Link from "next/link";

import { CentralAmericaLocator } from "@/components/honduras/CentralAmericaLocator";
import { hasTrueColourPicture, TRUECOLOR_CAPTION, TRUECOLOR_SRC } from "@/components/honduras/showcase";
import { buttonClass } from "@/components/shared/Button";
import { Chip } from "@/components/shared/Chip";
import { fieldInfo } from "@/components/shared/fieldMeta";
import { formatCoordinates } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import { fieldHref } from "@/components/shared/nav";
import { formatArea } from "@/components/shared/units";
import type { LoadedField } from "@/lib/content";

/** The short name for the pin: the place before the comma ("Choluteca, Honduras" -> "Choluteca"). */
function shortPlace(place: string): string {
  return place.split(",")[0]?.trim() || place;
}

export async function HondurasHero({ field, sample }: { field: LoadedField; sample: boolean }) {
  const hasPicture = await hasTrueColourPicture();
  const place = fieldInfo(field).place;
  const pin = shortPlace(place);
  const coordinates = formatCoordinates(field.lat, field.lon);
  // Honduras is metric: plot size in hectares (formatArea turns the file's acres into ha).
  const plotSize = formatArea(field.acres, "metric");
  const growNow = field.rotation?.label ? `${field.rotation.label} (assumed)` : null;

  // `figure` (mono, tight spaces) is for figures with units; names keep normal word spacing.
  const facts: { label: string; value: string; figure?: boolean }[] = [
    { label: "Place", value: place },
    ...(coordinates ? [{ label: "Coordinates", value: coordinates, figure: true }] : []),
    ...(plotSize ? [{ label: "Plot size", value: plotSize, figure: true }] : []),
    ...(growNow ? [{ label: "What you grow now", value: growNow }] : []),
  ];

  return (
    <section aria-labelledby="honduras-title" className="on-dark bg-teal-deep text-paper">
      <div className="mx-auto w-full max-w-[1200px] px-4 pb-12 pt-10 sm:px-6 md:pb-16 md:pt-16 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:gap-16">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone="inverse" icon="pin">
                Sample case · {place}
              </Chip>
              {sample ? <Chip tone="inverse">Sample values</Chip> : null}
            </div>
            <h1 id="honduras-title" className="mt-6 text-display">
              The dry corridor, read from orbit
            </h1>
            <p className="mt-6 max-w-[34em] text-lede text-on-dark-muted">
              The same method as the Charlotte-area fields, with coarser data, for maize growers in {pin}: what NASA
              satellites see over one plot, and three ways to farm it.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href={fieldHref(field.id)} className={buttonClass("inverse", "lg")}>
                Open the {pin} field
                <Icon name="arrowRight" />
              </Link>
              <Link href="/data" className={buttonClass("ghost-inverse", "lg")}>
                How the data works
              </Link>
            </div>
          </div>

          <figure className="m-0">
            <div className="overflow-hidden rounded-card border border-paper/20 bg-teal/30">
              {hasPicture ? (
                <div className="relative aspect-square">
                  {/* Plain img: a saved local file of unknown size, so next/image would need dimensions. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={TRUECOLOR_SRC}
                    alt={`NASA satellite picture of the land around ${pin}, Honduras, in true color`}
                    className="block size-full object-cover"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute left-1/2 top-1/2 size-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-paper bg-teal shadow-[0_1px_5px_rgb(18_38_42/0.5)]"
                  />
                </div>
              ) : (
                <div className="p-3">
                  <CentralAmericaLocator
                    lat={field.lat}
                    lon={field.lon}
                    pinLabel={pin}
                    description={`Locator map of Central America with ${pin}, Honduras marked${coordinates ? ` at ${coordinates}` : ""}`}
                  />
                </div>
              )}
            </div>
            <figcaption className="mt-3 text-caption text-on-dark-muted">
              {hasPicture ? (
                <>
                  {TRUECOLOR_CAPTION}. The pin marks the field point; one pixel is about 250 m, so the picture shows the
                  land around the field, not its boundary.
                </>
              ) : (
                <>
                  Locator drawn from simplified coastlines, not a measured map.
                  {coordinates ? <> Pin: <span className="figure text-paper/90">{coordinates}</span>.</> : null}
                </>
              )}
            </figcaption>
          </figure>
        </div>

        {facts.length > 0 ? (
          <dl className="m-0 mt-10 grid grid-cols-2 gap-x-8 gap-y-5 border-t border-paper/15 pt-6 md:mt-14 md:grid-flow-col md:grid-cols-none md:auto-cols-fr">
            {facts.map((fact) => (
              <div key={fact.label} className="min-w-0">
                <dt className="text-caption text-on-dark-muted">{fact.label}</dt>
                <dd className={`${fact.figure ? "figure" : "font-medium"} m-0 mt-2 text-[15px] leading-snug text-paper/90`}>
                  {fact.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
    </section>
  );
}
