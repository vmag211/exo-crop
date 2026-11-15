// Landing-page helpers that turn the frozen field files into globe markers and one honest fact.
// Pure and server-safe: no React, no browser APIs, no clock and no randomness, so it renders under
// Cache Components and runs under plain `node markers.ts` (type imports only).

import type { GlobeMarker } from "@/components/globe/markers";
import type { LoadedField } from "@/lib/content";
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
export function buildLandingMarkers(index: FieldIndex, choluteca: LoadedField | null): GlobeMarker[] {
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
    for (let i = markers.length - 1; i >= 0; i--) if (markers[i].id === CHOLUTECA_ID) markers.splice(i, 1);
    markers.push({
      id: CHOLUTECA_ID,
      lat: choluteca.lat,
      lon: choluteca.lon,
      label: "Choluteca, Honduras",
      detail: "Sample case: maize in the dry corridor",
      href: "/honduras",
      hrefLabel: "See the Honduras case",
      featured: true,
    });
  }
  return markers;
}

/**
 * How many different NASA datasets the loaded field files cite: the unique `dataset` names of every
 * Source object with provider "NASA", wherever it sits in a field file (findings, rotation
 * evidence, saved answers). Returns 0 when nothing is loaded, and the caller leaves the fact out.
 */
export function countNasaDatasets(fields: readonly (LoadedField | null | undefined)[]): number {
  const names = new Set<string>();
  const seen = new Set<object>();

  function walk(value: unknown, depth: number): void {
    if (!value || typeof value !== "object" || depth > 8 || seen.has(value)) return;
    seen.add(value);
    if (Array.isArray(value)) {
      for (const item of value) walk(item, depth + 1);
      return;
    }
    const record = value as Record<string, unknown>;
    if (record.provider === "NASA" && typeof record.dataset === "string" && record.dataset.trim() !== "") {
      names.add(record.dataset.trim());
    }
    for (const key of Object.keys(record)) walk(record[key], depth + 1);
  }

  for (const field of fields) walk(field, 0);
  return names.size;
}
