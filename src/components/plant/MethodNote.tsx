// A teal-deep note card on how the planting risk is made, linking to the data page. White text on the
// dark card (the `on-dark` rules in globals.css make text, links and focus rings white).
// Rendered inside the plant view (a client component), so it reads the language with useT.

import Link from "next/link";

import type { UnitSystem } from "@/components/shared/fieldMeta";
import { buttonClass } from "@/components/shared/Button";
import { CARD_DARK_CLASS } from "@/components/shared/Card";
import { Icon } from "@/components/shared/Icon";
import { formatRain } from "@/components/shared/units";
import { useLocale, useT } from "@/lib/i18n/client";

// The dry-spell definition behind every risk figure: pipeline/model/dataset.py Params
// (dry day under 1 mm, spell of 10 days, starting within 30 days of sowing). Documented on the data page.
const DRY_DAY_MM = 1;
const SPELL_DAYS = 10;
const HORIZON_DAYS = 30;

export function MethodNote({ units }: { units: UnitSystem }) {
  const t = useT();
  const dryDay = formatRain(DRY_DAY_MM, units, units === "us" ? 2 : 0, useLocale());
  return (
    <aside aria-label={t("plant.method.label")} className={`${CARD_DARK_CLASS} flex flex-col items-start gap-5 p-6 min-[1440px]:flex-row min-[1440px]:items-center min-[1440px]:justify-between min-[1440px]:gap-8`}>
      <div className="min-w-0 max-w-[40rem]">
        <p className="eyebrow">{t("plant.method.eyebrow")}</p>
        <h2 className="mt-2 text-h3 text-paper">{t("plant.method.title")}</h2>
        <p className="mt-2.5 text-[15px] leading-normal text-on-dark-muted">
          {t("plant.method.body1", { spell: SPELL_DAYS })} <span className="figure whitespace-nowrap text-paper">{dryDay}</span>{" "}
          {t("plant.method.body2", { horizon: HORIZON_DAYS })}
        </p>
      </div>
      <Link href="/data#planting" className={`${buttonClass("inverse", "sm")} shrink-0`}>
        {t("plant.method.link")}
        <Icon name="arrowRight" size={16} />
      </Link>
    </aside>
  );
}
