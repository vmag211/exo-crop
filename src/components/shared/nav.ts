// URL contract for the field workspace. Every link between views goes through fieldHref so the
// active scenario travels with the grower from the map to Compare and back.

import type { Locale } from "@/lib/i18n/locales";
import { translate } from "@/lib/i18n/translate";

export const VIEWS = ["story", "compare", "plant", "ask", "map"] as const;
export type ViewId = (typeof VIEWS)[number];

export const VIEW_LABEL: Record<ViewId, string> = {
  story: "Field story",
  compare: "Compare rotations",
  plant: "When to plant",
  ask: "Ask Exo Crop",
  map: "Map and what-ifs",
};

/** The label of a workspace view in the given language (English by default). */
export function viewLabel(view: ViewId, locale: Locale = "en"): string {
  return translate(locale, `shared.view.${view}`);
}

export function isViewId(value: string | null | undefined): value is ViewId {
  return !!value && (VIEWS as readonly string[]).includes(value);
}

export type FieldHrefOptions = {
  view?: ViewId;
  /** Scenario key such as "t+2_r-20"; omit or pass the baseline key for today. */
  scenario?: string | null;
  /** Plant view: crop to preselect. */
  crop?: string;
  /** Ask view: question to prefill. */
  q?: string;
  /** Set by the welcome page so the descent plays once. */
  fromWelcome?: boolean;
};

export const BASELINE_SCENARIO = "t+0_r+0";

/** /field/<id>?view=...&scenario=... */
export function fieldHref(fieldId: string, options: FieldHrefOptions = {}): string {
  const params = new URLSearchParams();
  if (options.view && options.view !== "story") params.set("view", options.view);
  if (options.scenario && options.scenario !== BASELINE_SCENARIO) params.set("scenario", options.scenario);
  if (options.crop) params.set("crop", options.crop);
  if (options.q) params.set("q", options.q);
  if (options.fromWelcome) params.set("from", "welcome");
  const query = params.toString();
  return `/field/${encodeURIComponent(fieldId)}${query ? `?${query}` : ""}`;
}

/** /field/<id>/rotation/<strategyId>?scenario=... */
export function rotationHref(fieldId: string, strategyId: string, scenario?: string | null): string {
  const base = `/field/${encodeURIComponent(fieldId)}/rotation/${encodeURIComponent(strategyId)}`;
  return scenario && scenario !== BASELINE_SCENARIO ? `${base}?scenario=${encodeURIComponent(scenario)}` : base;
}
