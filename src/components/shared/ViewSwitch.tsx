"use client";

// Shows the workspace view named by ?view= (story by default). The five views are rendered on the
// server and passed in as slots, so switching is instant and works offline.

import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

import { isViewId, type ViewId } from "@/components/shared/nav";

export function ViewSwitch({ views }: { views: Record<ViewId, ReactNode> }) {
  const param = useSearchParams().get("view");
  const view: ViewId = isViewId(param) ? param : "story";
  return <div key={view}>{views[view]}</div>;
}
