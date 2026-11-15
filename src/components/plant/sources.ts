// Where the planting numbers come from, as Source blocks for the source captions. Pure, no I/O.
//
// The planting block of a field file names no datasets of its own, so the blocks here are the ones
// the pipeline documents for it (pipeline/model/planting.py): rain history from NASA POWER, the
// size of the root-zone bucket from USDA SSURGO, the 16-day outlook from Open-Meteo. When the
// field's own findings or strategies cite the same dataset, that block wins ("as the data says").

import type { LoadedField } from "@/lib/content";
import type { Locale } from "@/lib/i18n/locales";
import { translate } from "@/lib/i18n/translate";
import type { Source } from "@/lib/types";

// pipeline/sources/power.py SOURCE. Docs: https://power.larc.nasa.gov/docs/
const POWER_FALLBACK: Source = {
  dataset: "NASA POWER daily (Agroclimatology)",
  provider: "NASA",
  years: "2000-2025",
  resolution: "0.5 x 0.625 deg", // localized in plantingSources
  url: "https://power.larc.nasa.gov/docs/",
};

// pipeline/sources/ssurgo.py SOURCE. Docs: https://sdmdataaccess.sc.egov.usda.gov/
const SSURGO_FALLBACK: Source = {
  dataset: "SSURGO (Soil Data Access)",
  provider: "USDA",
  resolution: "1:12,000-1:24,000 soil survey map units",
  url: "https://sdmdataaccess.sc.egov.usda.gov/",
};

// src/app/api/forecast/route.ts SOURCE. Docs: https://open-meteo.com/en/docs
const OPEN_METEO_FALLBACK: Source = {
  dataset: "Open-Meteo 16-day forecast",
  provider: "Open-Meteo",
  resolution: "daily, ~11 km (best-match models)",
  url: "https://open-meteo.com/en/docs",
};

const isSource = (value: unknown): value is Source => {
  if (typeof value !== "object" || value === null) return false;
  const s = value as Record<string, unknown>;
  return typeof s.dataset === "string" && typeof s.provider === "string" && typeof s.url === "string";
};

/** The first source the field's own findings and strategies cite for a dataset, else the pipeline's block. */
function cited(field: LoadedField, dataset: RegExp, fallback: Source): Source {
  const findings: unknown[] = Array.isArray(field.findings) ? field.findings : [];
  const strategies: unknown[] = Array.isArray(field.strategies) ? field.strategies : [];
  const pool: unknown[] = [];
  for (const f of findings) {
    const list = (f as { sources?: unknown } | null)?.sources;
    if (Array.isArray(list)) pool.push(...list);
  }
  for (const s of strategies) {
    const evidence = (s as { evidence?: unknown } | null)?.evidence;
    if (!Array.isArray(evidence)) continue;
    for (const e of evidence) pool.push((e as { source?: unknown } | null)?.source);
  }
  return pool.find((s): s is Source => isSource(s) && dataset.test(s.dataset)) ?? fallback;
}

export type PlantingSources = {
  /** Rain history and root-zone wetness behind the risk levels. */
  power: Source;
  /** Soil survey behind the size of the bucket. */
  ssurgo: Source;
};

/** The Open-Meteo block for a forecast that names no source of its own, in the reader's language. */
export function openMeteoFallback(locale: Locale = "en"): Source {
  return { ...OPEN_METEO_FALLBACK, resolution: translate(locale, "plant.src.openMeteoRes") };
}

export function plantingSources(field: LoadedField, locale: Locale = "en"): PlantingSources {
  return {
    power: cited(field, /\bPOWER\b/i, { ...POWER_FALLBACK, resolution: translate(locale, "plant.src.powerRes") }),
    ssurgo: cited(field, /SSURGO/i, { ...SSURGO_FALLBACK, resolution: translate(locale, "plant.src.ssurgoRes") }),
  };
}
