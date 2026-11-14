"use client";

// The five workspace views as large labelled items. The active view comes from ?view=, and the
// active scenario is carried along on every link.

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { Icon, type IconName } from "@/components/shared/Icon";
import { fieldHref, isViewId, VIEW_LABEL, VIEWS, type ViewId } from "@/components/shared/nav";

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
  return (
    <nav aria-label="Field views">
      <ul className="space-y-1">
        {VIEWS.map((v) => {
          const isActive = v === active;
          return (
            <li key={v}>
              <Link
                href={fieldHref(fieldId, { view: v, scenario })}
                aria-current={isActive ? "page" : undefined}
                className={`flex h-12 items-center gap-3 rounded-control px-3 text-[15px] font-medium no-underline transition-colors duration-150 ${
                  isActive ? "bg-sage-soft text-field-green" : "text-loam hover:bg-sage-soft/60"
                }`}
              >
                <Icon name={VIEW_ICON[v]} />
                {VIEW_LABEL[v]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
