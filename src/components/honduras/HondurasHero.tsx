// The top of /honduras: a full-bleed deep-teal section with white text. Eyebrow, the headline, one
// sentence on what the page shows, the 2018 crop-loss figure with its source, two buttons, a framed picture on the right (a saved NASA
// true-colour image when public/showcase/choluteca-truecolor.jpg exists, else the inline locator)
// and a facts row of mono figures read from the field file.
// Async server component: it checks for the picture once, behind "use cache". No network.

import Link from "next/link";

import { CentralAmericaLocator } from "@/components/honduras/CentralAmericaLocator";
import { hasTrueColourPicture, trueColourCaption, TRUECOLOR_SRC } from "@/components/honduras/showcase";
import { buttonClass } from "@/components/shared/Button";
import { Chip } from "@/components/shared/Chip";
import { fieldInfo } from "@/components/shared/fieldMeta";
import { formatCoordinates } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import { fieldHref } from "@/components/shared/nav";
import { formatArea } from "@/components/shared/units";
import type { LoadedField } from "@/lib/content";
import { getLocale, getT } from "@/lib/i18n/server";

/** The short name for the pin: the place before the comma ("Choluteca, Honduras" -> "Choluteca"). */
function shortPlace(place: string): string {
  return place.split(",")[0]?.trim() || place;
}

export async function HondurasHero({ field, sample }: { field: LoadedField; sample: boolean }) {
  const hasPicture = await hasTrueColourPicture();
  const locale = await getLocale();
  const t = await getT();
  const place = fieldInfo(field, locale).place;
  const pin = shortPlace(place);
  const coordinates = formatCoordinates(field.lat, field.lon, locale);
  // Honduras is metric: plot size in hectares (formatArea turns the file's acres into ha).
  const plotSize = formatArea(field.acres, "metric", locale);
  const growNow = field.rotation?.label ? t("honduras.hero.assumed", { label: field.rotation.label }) : null;

  // `figure` (mono, tight spaces) is for figures with units; names keep normal word spacing.
  const facts: { label: string; value: string; figure?: boolean }[] = [
    { label: t("honduras.hero.place"), value: place },
    ...(coordinates ? [{ label: t("honduras.hero.coords"), value: coordinates, figure: true }] : []),
    ...(plotSize ? [{ label: t("honduras.hero.plotSize"), value: plotSize, figure: true }] : []),
    ...(growNow ? [{ label: t("honduras.hero.growNow"), value: growNow }] : []),
  ];

  return (
    <section aria-labelledby="honduras-title" className="on-dark bg-teal-deep text-paper">
      <div className="mx-auto w-full max-w-[1200px] px-4 pb-12 pt-10 sm:px-6 md:pb-16 md:pt-16 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:gap-16">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone="inverse" icon="pin">
                {t("honduras.hero.chip", { place })}
              </Chip>
              {sample ? <Chip tone="inverse">{t("honduras.hero.sample")}</Chip> : null}
            </div>
            <h1 id="honduras-title" className="mt-6 text-display">
              {t("honduras.hero.title")}
            </h1>
            <p className="mt-6 max-w-[34em] text-lede text-on-dark-muted">{t("honduras.hero.lede", { pin })}</p>
            {/* Why this matters: the 2018 Dry Corridor crop survey. A published figure, not one of ours. */}
            <figure className="m-0 mt-8 max-w-[34em] border-l-2 border-wheat pl-5">
              <p className="m-0 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="figure text-[clamp(2.5rem,2rem+2vw,3.5rem)] font-medium leading-none tracking-[-0.03em] text-paper">
                  {t("honduras.hero.stat.value")}
                </span>
                <span className="min-w-0 flex-1 basis-[16rem] text-[15px] leading-snug text-paper/90">{t("honduras.hero.stat.label")}</span>
              </p>
              <figcaption className="mt-2 text-caption text-on-dark-muted">{t("honduras.hero.stat.source")}</figcaption>
            </figure>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href={fieldHref(field.id)} className={buttonClass("inverse", "lg")}>
                {t("honduras.hero.open", { pin })}
                <Icon name="arrowRight" />
              </Link>
              <Link href="/data" className={buttonClass("ghost-inverse", "lg")}>
                {t("honduras.hero.data")}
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
                    alt={t("honduras.hero.alt", { pin })}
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
                    description={
                      coordinates
                        ? t("honduras.hero.locatorAt", { pin, coordinates })
                        : t("honduras.hero.locator", { pin })
                    }
                  />
                </div>
              )}
            </div>
            <figcaption className="mt-3 text-caption text-on-dark-muted">
              {hasPicture ? (
                <>{t("honduras.hero.caption.picture", { caption: trueColourCaption(locale) })}</>
              ) : (
                <>
                  {t("honduras.hero.caption.locator")}
                  {coordinates ? <> {t("honduras.hero.pin")} <span className="figure text-paper/90">{coordinates}</span>.</> : null}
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
