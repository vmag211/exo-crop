// The heading block shared by both maps (the six-county layer map and the local satellite map):
// the "Map" eyebrow, the view's h1 on the type scale (the same size as the Story title), and one
// plain sentence under it.
// No hooks, so it works in a server or a client component.

import type { ReactNode } from "react";

export function MapHeader({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <header className="max-w-[680px]">
      <p className="eyebrow">Map</p>
      <h1 id={id} className="mt-2 text-h1">
        {title}
      </h1>
      <p className="mt-3 text-lede text-loam-2">{children}</p>
    </header>
  );
}
