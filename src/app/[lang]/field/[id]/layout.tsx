// Field workspace shell: slim header, sticky 240 px left rail, main panel (content max 1100 px).
// Below 1024 px the rail unfolds into the page (the aside is display: contents): the field name on
// top, the views as a sticky, sideways-scrolling tab bar under the header, then the view, then the
// rest of the rail (picture, missing services, Honduras card) after it.
// The rail says which field this is and what we honestly know about it: live analysis or sample
// numbers, where it is, which public services had nothing for this spot, and a way to the
// Honduras sample case. It works for frozen fields (data/fields) and live ones (any point on Earth).

import Link from "next/link";
import { notFound, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";

import { SaveFieldButton } from "@/components/saved/SaveFieldButton";
import { fieldInfo, fetchedOn, sourceLabel } from "@/components/shared/fieldMeta";
import { FieldLoading } from "@/components/shared/FieldLoading";
import { FieldLocator } from "@/components/shared/FieldLocator";
import { FieldTag } from "@/components/shared/FieldTag";
import { Footer } from "@/components/shared/Footer";
import { formatCoordinates } from "@/components/shared/format";
import { Header } from "@/components/shared/Header";
import { Icon } from "@/components/shared/Icon";
import { RailNav, RailNavList } from "@/components/shared/RailNav";
import { SatelliteTile } from "@/components/shared/SatelliteTile";
import { formatArea } from "@/components/shared/units";
import type { LoadedField } from "@/lib/content";
import { parseLiveFieldId } from "@/lib/fieldId";
import { getLocale, getT } from "@/lib/i18n/server";
import type { TFunction } from "@/lib/i18n/translate";

import { loadFieldOnce } from "../_lib/loadFieldOnce";

/** The frozen Honduras sample case (data/fields/choluteca.json). */
const HONDURAS_FIELD_ID = "choluteca";

/**
 * The rail picture's date: north of 30 degrees the default February day is snow (a blank white
 * square), so show a clear August day instead; elsewhere the default stays. Same rule as the
 * map view's starting date (src/components/map/LocalMap.tsx).
 */
/** The views: a sticky tab bar under the header on small screens, a plain list in the rail from 1024 px. */
const NAV_SLOT =
  "order-2 sticky top-16 z-20 mt-4 border-b border-line bg-cream/95 backdrop-blur lg:static lg:z-auto lg:order-none lg:mt-0 lg:border-0 lg:bg-transparent lg:backdrop-blur-none";

/** The rest of the rail: after the view on small screens, back in the rail (display: contents) from 1024 px. */
const REST_SLOT =
  "order-4 flex flex-col gap-4 border-t border-line px-4 py-6 sm:flex-row sm:flex-wrap sm:items-start sm:gap-6 sm:px-6 lg:contents";

const tileDate = (lat: number) => (lat > 30 ? "2025-08-15" : undefined);

/**
 * A service name as a grower can read it. The live analysis reports raw dataset titles
 * ("MODIS/Terra Vegetation Indices 16-Day 250 m (MOD13Q1) via ORNL DAAC"), so the greenness one
 * becomes plain words with what happens instead; any other name stays as given.
 */
const plainSourceLabel = (label: string, t: TFunction) =>
  /modis|mod13/i.test(label) ? t("pages.rail.modis") : label;

export default function FieldLayout({ children, params }: LayoutProps<"/[lang]/field/[id]">) {
  return (
    <>
      <Header />
      <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col lg:flex-row">
        <aside className="contents lg:sticky lg:top-16 lg:flex lg:h-[calc(100dvh-4rem)] lg:w-60 lg:shrink-0 lg:flex-col lg:gap-4 lg:overflow-y-auto lg:border-r lg:border-line lg:px-4 lg:py-5">
          {/* The field id is URL data: read it inside Suspense so the shell is instant. */}
          <Suspense fallback={<FieldLoading compact />}>
            <Rail params={params} />
          </Suspense>
        </aside>
        <main id="main" tabIndex={-1} className="order-3 min-w-0 flex-1 px-4 py-6 outline-none sm:px-6 md:py-8 lg:order-none lg:px-10">
          <div className="mx-auto w-full max-w-[1100px]">{children}</div>
        </main>
      </div>
      <Footer />
    </>
  );
}

async function Rail({ params }: Pick<LayoutProps<"/[lang]/field/[id]">, "params">) {
  const { id } = await params;
  const locale = await getLocale();
  const t = await getT();

  let field: LoadedField | null;
  try {
    field = await loadFieldOnce(id);
  } catch (error) {
    // A public data service failed while a live field was being read. The page beside the rail shows
    // the error (error.tsx) with a way to retry; the rail still lets the grower leave.
    unstable_rethrow(error);
    return <RailUnavailable id={id} />;
  }
  if (!field) notFound();

  const info = fieldInfo(field, locale);
  const area = formatArea(field.acres, info.units, locale);
  const readOn = info.live ? fetchedOn(info, locale) : null;
  const missing = [...new Set(info.sourcesUnavailable.map((name) => plainSourceLabel(sourceLabel(name, locale), t)))];
  const isHonduras = field.id === HONDURAS_FIELD_ID;

  return (
    <>
      <div className="order-1 px-4 pt-5 sm:px-6 lg:order-none lg:px-1 lg:pt-0">
        <p className="eyebrow">{t("pages.rail.yourField")}</p>
        <p className="mt-1.5 text-h4">{field.name}</p>
        <p className="mt-1.5 text-small text-loam-2">{info.place}</p>
        <p className="text-caption text-muted">{info.regionLabel}</p>
        {area ? <p className="figure mt-1.5 text-small text-loam">{area}</p> : null}
        <FieldTag info={info} className="mt-3" />
        <SaveFieldButton fieldId={field.id} name={field.name} lat={field.lat} lon={field.lon} className="mt-3" />
      </div>

      <div className={NAV_SLOT}>
        <Suspense fallback={<RailNavList fieldId={field.id} active={null} />}>
          <RailNav fieldId={field.id} />
        </Suspense>
      </div>

      <div className={REST_SLOT}>
      <div>
        {info.inSixCounties ? (
          <div className="w-fit overflow-hidden rounded-control border border-line bg-cream">
            <FieldLocator lat={field.lat} lon={field.lon} label={t("pages.rail.locatorLabel", { name: field.name, place: info.place })} size={150} />
          </div>
        ) : (
          <SatelliteTile
            lat={field.lat}
            lon={field.lon}
            label={t("pages.rail.satelliteLabel", { name: field.name })}
            halfWidthKm={5}
            size={150}
            layer="truecolor"
            date={tileDate(field.lat)}
            caption
          />
        )}
        {readOn ? (
          <p className="mt-3 px-1 text-caption text-muted">
            {/* USDA covers the United States only; elsewhere the weather and elevation come from NASA and Open-Meteo. */}
            {t(info.units === "us" ? "pages.rail.readUs" : "pages.rail.readOther", { date: readOn })}
          </p>
        ) : null}
      </div>

      {missing.length > 0 ? (
        <details className="group px-1">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-md text-caption font-medium text-loam-2 hover:text-loam [&::-webkit-details-marker]:hidden">
            {t("pages.rail.noData", { count: missing.length })}
            <Icon name="chevronDown" size={16} className="transition-transform duration-150 group-open:rotate-180" />
          </summary>
          <ul className="mt-1.5 space-y-1 text-caption text-muted">
            {missing.map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ul>
        </details>
      ) : null}

      <div className="mt-auto flex flex-col gap-3">
        {info.sample ? (
          <p className="rounded-control border border-dashed border-wheat bg-paper/70 px-3 py-2.5 text-caption leading-snug text-loam-2">
            {t("pages.rail.sample")}
          </p>
        ) : null}
        <HondurasCard here={isHonduras} />
      </div>
      </div>
    </>
  );
}

/**
 * The rail when the field could not be read: the coordinates of a live id (nothing else is known)
 * and the way back. The error itself is shown beside it.
 */
async function RailUnavailable({ id }: { id: string }) {
  const locale = await getLocale();
  const t = await getT();
  const point = parseLiveFieldId(id);
  const where = point ? formatCoordinates(point.lat, point.lon, locale) : null;
  return (
    <>
      <div className="order-1 px-4 py-5 sm:px-6 lg:order-none lg:px-1 lg:py-0">
        <p className="eyebrow">{t("pages.rail.yourField")}</p>
        <p className="mt-1.5 text-h4">{point ? t("pages.rail.spot") : t("pages.rail.thisField")}</p>
        {where ? <p className="figure mt-1.5 text-small text-loam-2">{where}</p> : null}
        <p className="mt-2 text-caption text-muted">{t("pages.rail.unreadable")}</p>
      </div>
      <div className={REST_SLOT}>
        <div className="mt-auto flex flex-col gap-3">
          <HondurasCard here={false} />
        </div>
      </div>
    </>
  );
}

/**
 * A pointer to the Honduras sample case: a small dark teal card with white text. On the Honduras
 * field itself it just says where to read the story. The whole card is the link.
 */
async function HondurasCard({ here }: { here: boolean }) {
  const t = await getT();
  return (
    <div
      className={
        "on-dark relative rounded-control bg-teal-deep px-4 py-3.5 text-paper transition-colors duration-150 hover:bg-teal " +
        "has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-teal"
      }
    >
      <p className="eyebrow">{t("pages.rail.honduras.eyebrow")}</p>
      {here ? null : <p className="mt-1.5 text-small font-medium leading-snug">{t("pages.rail.honduras.place")}</p>}
      <p className={`${here ? "mt-1.5" : "mt-2"} text-small`}>
        <Link href="/honduras" className="font-medium after:absolute after:inset-0 after:rounded-control focus-visible:outline-none">
          {here ? t("pages.rail.honduras.read") : t("pages.rail.honduras.open")}
        </Link>
      </p>
    </div>
  );
}
