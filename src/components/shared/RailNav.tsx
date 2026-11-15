"use client";

// The five workspace views as labelled items. The active view comes from ?view=, and the active
// scenario is carried along on every link. Active: a 3 px teal bar on the left, teal-soft ground,
// teal medium-weight label. The others sit in loam-2 and lift to white on hover.

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { Icon, type IconName } from "@/components/shared/Icon";
import { fieldHref, isViewId, viewLabel, VIEWS, type ViewId } from "@/components/shared/nav";
import { useLocale, useT } from "@/lib/i18n/client";

const VIEW_ICON: Record<ViewId, IconName> = {
  story: "story",
  compare: "compare",
  plant: "calendar",
  ask: "chat",
  map: "map",
};

export function RailNav({ fieldId }: { fieldId: string }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const onRotation = pathname.includes("/rotation/");
  const view = params.get("view");
  const active: ViewId = onRotation ? "compare" : isViewId(view) ? view : "story";
  const scenario = params.get("scenario");

  return <RailNavList fieldId={fieldId} active={active} scenario={scenario} />;
}

/** Also used as the Suspense fallback (no active item until the URL is known). */
export function RailNavList({ fieldId, active, scenario }: { fieldId: string; active: ViewId | null; scenario?: string | null }) {
  const t = useT();
  const locale = useLocale();
  return (
    <nav aria-label={t("shared.rail.views")}>
      <ul className="space-y-1">
        {VIEWS.map((v) => {
          const isActive = v === active;
          return (
            <li key={v}>
              <Link
                href={fieldHref(fieldId, { view: v, scenario })}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex h-11 items-center gap-3 rounded-control px-3.5 text-[15px] no-underline transition-colors duration-150 ${
                  isActive
                    ? "bg-teal-soft font-medium text-teal before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full before:bg-teal"
                    : "text-loam-2 hover:bg-paper hover:text-loam"
                }`}
              >
                <Icon name={VIEW_ICON[v]} className="size-[18px]" />
                {viewLabel(v, locale)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
