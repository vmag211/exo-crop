// The heading block shared by both maps (the six-county layer map and the local satellite map):
// the "Map" eyebrow, the view's h1 on the type scale (the same size as the Story title), and one
// plain sentence under it.
// Only rendered from client components (MapView, LocalMap), so it reads the language with useT.

import type { ReactNode } from "react";

import { useT } from "@/lib/i18n/client";

export function MapHeader({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const t = useT();
  return (
    <header className="max-w-[680px]">
      <p className="eyebrow">{t("map.eyebrow")}</p>
      <h1 id={id} className="mt-2 text-h1">
        {title}
      </h1>
      <p className="mt-3 text-lede text-loam-2">{children}</p>
    </header>
  );
}
