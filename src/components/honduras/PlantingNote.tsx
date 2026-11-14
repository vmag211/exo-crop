// A short "when to plant" summary for one strategy: the lowest-risk day in the 14-day window and
// how risky the window is overall. Numbers come from planting in data/fields/choluteca.json.
// Server-safe. Renders nothing if the planting block is missing pieces.

import { formatDay } from "@/components/shared/format";
import { cropLabel } from "@/components/shared/crops";
import { Icon } from "@/components/shared/Icon";
import { RiskLevel } from "@/components/shared/RiskLevel";
import type { Planting, RiskLevel as Level } from "@/lib/types";

const LEVELS: readonly Level[] = ["low", "medium", "high"];

export function PlantingNote({ planting }: { planting: Planting }) {
  const days = Array.isArray(planting.days) ? planting.days : [];
  const best = days.find((d) => d.date === planting.bestDate);
  if (!best || typeof best.risk !== "number" || !LEVELS.includes(best.level)) return null;

  const highDays = days.filter((d) => d.level === "high").length;
  const percent = Math.round(best.risk * 100);
  const crop = cropLabel(planting.crop).toLowerCase();

  return (
    <div className="rounded-control border border-line bg-oat px-4 py-4">
      <p className="flex items-center gap-2 font-display text-[17px] font-semibold tracking-tight text-loam">
        <Icon name="calendar" />
        When to plant {crop}
      </p>
      <p className="mt-2 text-[15px] text-loam">
        Lowest dry-spell risk in the next {days.length} days:{" "}
        <span className="font-medium">{formatDay(planting.bestDate)}</span>.
      </p>
      <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] text-loam-2">
        <RiskLevel level={best.level} suffix="" />
        <span>
          <span className="figure text-loam">{percent} %</span> chance of a damaging dry spell that day
        </span>
      </p>
      <p className="mt-2 text-[15px] text-loam-2">
        <span className="figure text-loam">
          {highDays} of {days.length}
        </span>{" "}
        days in this window are high risk.
      </p>
      {planting.modelNote ? <p className="mt-2 text-[13px] leading-snug text-muted">{planting.modelNote}</p> : null}
    </div>
  );
}
