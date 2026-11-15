"use client";

// The Suspense fallback for the field page and the workspace rail. A frozen field opens at once, so
// it gets a one-line "Opening your field". A live field (any point on Earth, id from
// src/lib/fieldId.ts) is analysed on the server from public services and can take several seconds,
// so it gets a calm panel that says what is being read and from where.
// No progress bar and no timers: the list names the services, it does not pretend to tick them off.
//
// The id comes from the URL (useParams). Routes that have generateStaticParams give the id on the
// server too, so no extra Suspense boundary is needed around this component.
// Source: node_modules/next/dist/docs/01-app/03-api-reference/04-functions/use-params.md

import { useParams } from "next/navigation";

import { SatelliteTile } from "@/components/shared/SatelliteTile";
import { LoadingState } from "@/components/shared/States";
import { parseLiveFieldId } from "@/lib/fieldId";
import { useLocale, useT } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/locales";
import { translate, type MessageKey } from "@/lib/i18n/translate";

/** What a live analysis reads, in the order the grower thinks of it, with the service behind each (message keys for the words). */
const READS: readonly { what: MessageKey; source: string; note?: MessageKey }[] = [
  { what: "shared.loading.readWeather", source: "NASA POWER" },
  { what: "shared.loading.readSoil", source: "USDA SSURGO", note: "shared.loading.usOnly" },
  { what: "shared.loading.readGreen", source: "NASA MODIS" },
  { what: "shared.loading.readCrops", source: "USDA Cropland Data Layer", note: "shared.loading.usOnly" },
  { what: "shared.loading.readForecast", source: "Open-Meteo forecast" },
];

function decoded(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** 34.98, -80.47 -> "34.980° N, 80.470° W": three decimals, the precision a live id carries (about 100 m). */
function pointText(lat: number, lon: number, locale: Locale): string {
  const ns = translate(locale, lat < 0 ? "shared.compass.s" : "shared.compass.n");
  const ew = translate(locale, lon < 0 ? "shared.compass.w" : "shared.compass.e");
  return `${Math.abs(lat).toFixed(3)}° ${ns}, ${Math.abs(lon).toFixed(3)}° ${ew}`;
}

export function FieldLoading({ compact = false, label }: { compact?: boolean; label?: string }) {
  const t = useT();
  const locale = useLocale();
  const raw = useParams<{ id?: string | string[] }>()?.id;
  const id = typeof raw === "string" ? decoded(raw) : null;
  const point = id ? parseLiveFieldId(id) : null;

  // A frozen field: its data is on disk and arrives at once.
  if (!point) {
    return compact ? (
      <div className="px-1">
        <p className="eyebrow">{t("shared.loading.yourField")}</p>
        <LoadingState label={t("shared.loading.opening")} className="mt-2" />
      </div>
    ) : (
      <LoadingState label={label ?? t("shared.loading.openingField")} className="py-10" />
    );
  }

  const where = pointText(point.lat, point.lon, locale);

  // In the rail: the same message, short, with a quiet block where the satellite picture will go.
  if (compact) {
    return (
      <div role="status" aria-live="polite" className="px-1">
        <p className="eyebrow">{t("shared.tag.live")}</p>
        <p className="mt-1.5 text-h4">{t("shared.loading.readingNasa")}</p>
        <p className="figure mt-1 text-caption text-loam-2">{where}</p>
        <div aria-hidden="true" className="mt-4 size-[206px] animate-pulse rounded-control border border-line bg-paper motion-reduce:animate-none" />
      </div>
    );
  }

  return (
    <section
      role="status"
      aria-live="polite"
      aria-labelledby="field-loading-heading"
      className="rounded-card border border-line bg-paper p-8 shadow-card"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-10">
        <div className="min-w-0">
          <p className="eyebrow">{t("shared.tag.live")}</p>
          <h1 id="field-loading-heading" className="mt-3 text-h2">
            {t("shared.loading.readingSpot")}
          </h1>
          <p className="figure mt-3 text-body text-loam-2">{where}</p>

          <ul className="mt-7 space-y-3.5 border-t border-line pt-6">
            {READS.map((read) => (
              <li key={read.source} className="flex items-start gap-3 text-body text-loam-2">
                <span aria-hidden="true" className="mt-[0.6rem] size-1.5 shrink-0 rounded-full bg-sage" />
                <span>
                  {t(read.what)}: <span className="font-medium text-loam">{read.source}</span>
                  {read.note ? <span className="text-muted"> ({t(read.note)})</span> : null}
                </span>
              </li>
            ))}
          </ul>

          <p className="mt-7 max-w-[34em] text-caption text-muted">
            {t("shared.loading.slow")}
          </p>
        </div>

        {/* The picture needs no analysis, so it can show the ground while the numbers are read. */}
        <SatelliteTile
          lat={point.lat}
          lon={point.lon}
          label={t("shared.loading.satellite", { where })}
          halfWidthKm={5}
          size={248}
          layer="truecolor"
          caption
        />
      </div>
    </section>
  );
}
