// A short "when to plant" summary for one strategy: the least risky day in the frozen 14-day
// window and how risky the window is overall. Numbers come from planting in
// data/fields/choluteca.json. The window is dated (the file is frozen), never "the next 14 days".
// Server-safe. Renders nothing if the planting block is missing pieces.

import { formatDay } from "@/components/shared/format";
import { cropLabel } from "@/components/shared/crops";
import { Icon } from "@/components/shared/Icon";
import { RiskLevel } from "@/components/shared/RiskLevel";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import type { Glossary, Planting, RiskLevel as Level } from "@/lib/types";

const LEVELS: readonly Level[] = ["low", "medium", "high"];

/** "2026-11-15" -> "2026". */
const yearOf = (iso: string) => iso.slice(0, 4);

/** "Sun, Nov 15 and Sat, Nov 28, 2026" (the year is added to the first day only if it differs). */
function windowWords(first: string, last: string): string {
  const firstPart = yearOf(first) === yearOf(last) ? formatDay(first) : `${formatDay(first)}, ${yearOf(first)}`;
  return `${firstPart} and ${formatDay(last)}, ${yearOf(last)}`;
}

/** The usual sowing window drawn in the season bars is May to July for this crop in Choluteca. */
function outsideUsualWindow(iso: string): boolean {
  const month = Number(iso.slice(5, 7));
  return Number.isFinite(month) && (month < 5 || month > 7);
}

export function PlantingNote({ planting, glossary }: { planting: Planting; glossary: Glossary }) {
  const days = Array.isArray(planting.days) ? planting.days : [];
  const best = days.find((d) => d.date === planting.bestDate);
  if (!best || typeof best.risk !== "number" || !LEVELS.includes(best.level)) return null;

  const highDays = days.filter((d) => d.level === "high").length;
  const mostlyRisky = highDays * 2 > days.length;
  const percent = Math.round(best.risk * 100);
  const crop = cropLabel(planting.crop).toLowerCase();
  const late = outsideUsualWindow(planting.bestDate);
  const lateNote = late
    ? `This is a late sowing, outside the usual planting window in the bars above${mostlyRisky ? ", so most days are risky" : ""}.`
    : "";
  const first = days[0].date;
  const last = days[days.length - 1].date;

  return (
    <div className="rounded-control border border-line bg-cream px-4 py-4">
      <p className="flex items-start gap-2 font-display text-[17px] font-semibold leading-snug tracking-tight text-loam">
        <Icon name="calendar" className="mt-0.5 shrink-0" />
        <span>
          If you plant {crop} between {windowWords(first, last)}
        </span>
      </p>
      <p className="mt-2 text-[15px] text-loam">
        Least risky day in this window: <span className="font-medium">{formatDay(planting.bestDate)}</span>.
        {lateNote ? ` ${lateNote}` : ""}
      </p>
      <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] text-loam-2">
        <RiskLevel level={best.level} suffix="" />
        <span>
          <span className="figure text-loam">{percent}%</span> chance of a damaging dry spell if you plant that day
        </span>
      </p>
      <p className="mt-2 text-[15px] text-loam-2">
        <span className="figure text-loam">
          {highDays} of {days.length}
        </span>{" "}
        days in this window are high risk.
      </p>
      {planting.modelNote ? <p className="mt-2 text-[15px] leading-snug text-loam-2">{planting.modelNote}</p> : null}
      <p className="mt-2 text-[15px] text-loam-2">Advice only: check with your local extension technician.</p>
      <WhatDoesThisMean glossary={glossary} glossaryKey="dry-spell" className="mt-2" />
    </div>
  );
}
