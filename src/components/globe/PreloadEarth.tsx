"use client";

// Warms the Earth texture while the grower is still on the welcome page, so the descent starts
// on its first frame. Renders nothing.

import { useEffect } from "react";

import { preloadEarth } from "@/components/globe/earth";

export function PreloadEarth() {
  useEffect(() => {
    preloadEarth().catch(() => {});
  }, []);
  return null;
}
