// A teal-deep note card on how the planting risk is made, linking to the data page. White text on the
// dark card (the `on-dark` rules in globals.css make text, links and focus rings white). Server-safe.

import Link from "next/link";

import type { UnitSystem } from "@/components/shared/fieldMeta";
import { buttonClass } from "@/components/shared/Button";
import { CARD_DARK_CLASS } from "@/components/shared/Card";
import { Icon } from "@/components/shared/Icon";
import { formatRain } from "@/components/shared/units";

// The dry-spell definition behind every risk figure: pipeline/model/dataset.py Params
// (dry day under 1 mm, spell of 10 days, starting within 30 days of sowing). Documented on the data page.
const DRY_DAY_MM = 1;
const SPELL_DAYS = 10;
const HORIZON_DAYS = 30;

export function MethodNote({ units }: { units: UnitSystem }) {
  const dryDay = formatRain(DRY_DAY_MM, units, units === "us" ? 2 : 0);
  return (
    <aside aria-label="How the planting advice works" className={`${CARD_DARK_CLASS} flex flex-col items-start gap-5 p-6 min-[1440px]:flex-row min-[1440px]:items-center min-[1440px]:justify-between min-[1440px]:gap-8`}>
      <div className="min-w-0 max-w-[40rem]">
        <p className="eyebrow">How the method works</p>
        <h2 className="mt-2 text-h3 text-paper">The risk comes from past seasons, not a guess</h2>
        <p className="mt-2.5 text-[15px] leading-normal text-on-dark-muted">
          Each day{"'"}s risk is the chance that a damaging dry spell follows sowing: {SPELL_DAYS} or more days in a row
          with under <span className="figure whitespace-nowrap text-paper">{dryDay}</span> of rain a day, starting within{" "}
          {HORIZON_DAYS} days. It is worked out from rain records of past seasons. The forecast only fills in each day{"'"}s
          weather, and you decide when to sow.
        </p>
      </div>
      <Link href="/data#planting" className={`${buttonClass("inverse", "sm")} shrink-0`}>
        How the planting advice works
        <Icon name="arrowRight" size={16} />
      </Link>
    </aside>
  );
}
