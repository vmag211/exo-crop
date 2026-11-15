// The selected day, read out in full: its risk as a plain figure, the reasons the field data gives
// for it (quoted as written), and that day's forecast rain and temperature when a forecast is in.
// The forecast figures arrive already in the field's units (see forecastDays.ts).

import type { DayWeather } from "@/components/plant/forecastDays";
import type { WeatherState } from "@/components/plant/DayCalendar";
import { percentLabel, riskPercent } from "@/components/plant/planting";
import { Chip } from "@/components/shared/Chip";
import { formatDay } from "@/components/shared/format";
import { RiskLevel } from "@/components/shared/RiskLevel";
import { EmptyState } from "@/components/shared/States";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import { useLocale, useT } from "@/lib/i18n/client";
import type { Glossary, PlantingDay } from "@/lib/types";

export function DayDetail({
  id,
  day,
  isBest,
  isPast,
  crop,
  glossary,
  weather,
  weatherState,
  forecastLabel,
  forecastAnswered,
}: {
  id: string;
  day: PlantingDay;
  isBest: boolean;
  isPast: boolean;
  crop: string;
  glossary: Glossary;
  weather: DayWeather | undefined;
  weatherState: WeatherState;
  /** "Live forecast" or "Saved forecast", with the source name. */
  forecastLabel: string | null;
  /** A forecast came back (live or saved), even if its dates miss the planting days. */
  forecastAnswered: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const rows: [string, string | null][] = weather
    ? [
        [t("plant.detail.rain"), weather.rain],
        [t("plant.detail.rainChance"), weather.rainChance],
        [t("plant.detail.high"), weather.high],
        [t("plant.detail.low"), weather.low],
      ]
    : [];
  const shown = rows.filter((row): row is [string, string] => row[1] !== null);

  return (
    <section
      id={id}
      aria-label={t("plant.detail.aria", { day: formatDay(day.date, locale) })}
      className="mt-6 grid grid-cols-1 gap-x-8 gap-y-5 border-t border-line pt-6 md:grid-cols-[13rem_minmax(0,1fr)]"
    >
      <div>
        <p className="eyebrow">{t("plant.detail.selected")}</p>
        <h3 className="mt-1.5 text-h3">{formatDay(day.date, locale)}</h3>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {isBest ? (
            <Chip tone="teal" icon="check">
              {t("plant.bestDay")}
            </Chip>
          ) : null}
          <RiskLevel level={day.level} />
          {isPast ? <Chip tone="outline">{t("plant.detail.past")}</Chip> : null}
        </div>
        <p className="mt-5">
          <span className="figure block text-[clamp(1.875rem,1.2rem+2.8vw,2.75rem)] font-medium leading-none text-loam">{percentLabel(riskPercent(day.risk))}</span>
          <span className="mt-2 block text-small text-loam-2">{t("plant.detail.chance", { crop })}</span>
        </p>
      </div>

      <div className="min-w-0 space-y-6">
        <div>
          <h4 className="text-h4">{t("plant.detail.why", { level: t(`plant.riskLower.${day.level}`) })}</h4>
          {day.reasons.length > 0 ? (
            <ul className="mt-2.5 space-y-2 text-[15px] leading-snug text-loam">
              {day.reasons.map((reason) => (
                <li key={reason} className="flex gap-2.5">
                  <span aria-hidden="true" className="mt-[8px] size-1.5 shrink-0 rounded-full bg-teal" />
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState className="mt-2.5">{t("plant.detail.noReasons")}</EmptyState>
          )}
          <WhatDoesThisMean glossary={glossary} glossaryKey="dry-spell" className="mt-3" />
        </div>

        <div>
          <h4 className="text-h4">{t("plant.detail.weather")}</h4>
          {weatherState === "loading" ? (
            // The header above the calendar already shows the one loading cue; this is plain text.
            <p className="mt-2 text-[15px] leading-snug text-muted">{t("plant.detail.checking")}</p>
          ) : shown.length > 0 ? (
            <>
              <dl className="mt-2.5 grid grid-cols-2 gap-2.5 min-[1440px]:grid-cols-4">
                {shown.map(([name, value]) => (
                  <div key={name} className="min-w-0 rounded-control bg-cream px-3 py-2.5">
                    <dt className="text-caption text-muted">{name}</dt>
                    <dd className="figure mt-0.5 text-[16px] font-medium text-loam">{value}</dd>
                  </div>
                ))}
              </dl>
              {forecastLabel ? <p className="mt-2 text-caption text-muted">{forecastLabel}</p> : null}
            </>
          ) : (
            <p className="mt-2 text-[15px] leading-snug text-loam-2">
              {weatherState !== "none"
                ? t("plant.detail.notCovered")
                : forecastAnswered
                  ? t("plant.detail.gotNotCovered")
                  : t("plant.detail.noForecast")}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
