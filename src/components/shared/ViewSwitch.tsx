"use client";

// Shows the workspace view named by ?view= (story by default). The five views are rendered on the
// server and passed in as slots, so switching is instant and works offline. A view fades in over
// 160 ms when it is switched to (opacity only: a transform would trap the views' sticky parts).
// The keyframes ride along as a hoisted <style>, so no global stylesheet needs to know about them;
// reduced-motion users get no fade (globals.css shortens every animation for them).

import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

import { isViewId, type ViewId } from "@/components/shared/nav";

export function ViewSwitch({ views }: { views: Record<ViewId, ReactNode> }) {
  const param = useSearchParams().get("view");
  const view: ViewId = isViewId(param) ? param : "story";
  return (
    <>
      <style href="view-switch-fade" precedence="default">
        {"@keyframes view-switch-fade{from{opacity:0}to{opacity:1}}"}
      </style>
      <div key={view} data-view={view} style={{ animation: "view-switch-fade 160ms ease-out backwards" }}>
        {views[view]}
      </div>
    </>
  );
}
