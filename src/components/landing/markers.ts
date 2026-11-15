// Landing-page helper that turns the frozen field files into globe markers.
// Pure and server-safe: no React, no browser APIs, no clock and no randomness, so it renders under
// Cache Components and runs under plain `node markers.ts` (type imports only).

import type { GlobeMarker } from "@/components/globe/markers";
import type { LoadedField } from "@/lib/content";
import type { TFunction } from "@/lib/i18n/translate";
import type { FieldIndex } from "@/lib/types";

/** The sample case lives outside the index by design (it is not a USDA field), so it is added by id. */
const CHOLUTECA_ID = "choluteca";

/** An optional string key on an index item (admin, country, ...): read with a guard, never assumed. */
function optionalText(item: object, key: string): string | null {
  const value = (item as Record<string, unknown>)[key];
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function isCoordinate(lat: unknown, lon: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lon === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180
  );
}

/**
 * Every frozen field is a dot on the hero globe, and Choluteca, Honduras is the one featured dot
 * (a larger, always-labelled marker with a link to its own page). Items with a missing or
 * non-finite coordinate are skipped rather than drawn at 0, 0.
 */
export function buildLandingMarkers(
  index: FieldIndex,
  choluteca: LoadedField | null,
  t: TFunction,
): GlobeMarker[] {
  const markers: GlobeMarker[] = [];

  for (const item of Array.isArray(index) ? index : []) {
    if (!item || typeof item.id !== "string" || !isCoordinate(item.lat, item.lon)) continue;
    const detail = [optionalText(item, "admin") ?? optionalText(item, "county"), optionalText(item, "country")]
      .filter(Boolean)
      .join(", ");
    markers.push({
      id: item.id,
      lat: item.lat,
      lon: item.lon,
      label: typeof item.name === "string" && item.name.trim() !== "" ? item.name : item.id,
      ...(detail ? { detail } : {}),
    });
  }

  // The featured marker comes from the loaded file. If the index also lists Choluteca, that plain
  // dot is replaced (never drawn twice); if the file did not load, the plain dot stays.
  if (choluteca && isCoordinate(choluteca.lat, choluteca.lon)) {
    // The index's other Dry Corridor fields are the neighbours the sample case sits among.
    const nearby = (Array.isArray(index) ? index : []).filter(
      (item) => item?.region === "dry-corridor" && item.id !== CHOLUTECA_ID,
    ).length;
    const base = t("landing.marker.choluteca.base");
    for (let i = markers.length - 1; i >= 0; i--) if (markers[i].id === CHOLUTECA_ID) markers.splice(i, 1);
    markers.push({
      id: CHOLUTECA_ID,
      lat: choluteca.lat,
      lon: choluteca.lon,
      label: "Choluteca, Honduras",
      detail:
        nearby > 0
          ? t(nearby === 1 ? "landing.marker.choluteca.nearby.one" : "landing.marker.choluteca.nearby.other", { base, count: nearby })
          : base,
      href: "/honduras",
      hrefLabel: t("landing.marker.choluteca.link"),
      featured: true,
    });
  }
  return markers;
}
