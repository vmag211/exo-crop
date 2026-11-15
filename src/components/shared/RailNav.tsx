"use client";

// The five workspace views as labelled items. The active view comes from ?view=, and the active
// scenario is carried along on every link. Active: a 3 px teal bar on the left, teal-soft ground,
// teal medium-weight label. The others sit in loam-2 and lift to white on hover.

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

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
  const listRef = useRef<HTMLUListElement>(null);
  // On a narrow screen the list is a sideways tab bar: bring the current view into sight.
  useEffect(() => {
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !item || list.scrollWidth <= list.clientWidth) return;
    const left = item.offsetLeft;
    if (left < list.scrollLeft || left + item.offsetWidth > list.scrollLeft + list.clientWidth) {
      list.scrollLeft = Math.max(0, left - 16);
    }
  }, [active]);

  const t = useT();
  const locale = useLocale();
  return (
    <nav aria-label={t("shared.rail.views")}>
      <ul ref={listRef} className="relative flex gap-1 overflow-x-auto px-4 py-1.5 [scrollbar-width:none] sm:px-6 lg:block lg:space-y-1 lg:overflow-visible lg:p-0">
        {VIEWS.map((v) => {
          const isActive = v === active;
          return (
            <li key={v} className="shrink-0">
              <Link
                href={fieldHref(fieldId, { view: v, scenario })}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex h-11 items-center gap-2 whitespace-nowrap rounded-control px-3 text-[15px] no-underline transition-colors duration-150 lg:gap-3 lg:px-3.5 ${
                  isActive
                    ? "bg-teal-soft font-medium text-teal before:absolute before:inset-x-3 before:bottom-0 before:h-[3px] before:rounded-t-full before:bg-teal lg:before:inset-x-auto lg:before:inset-y-2 lg:before:bottom-auto lg:before:left-0 lg:before:h-auto lg:before:w-[3px] lg:before:rounded-t-none lg:before:rounded-r-full"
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
