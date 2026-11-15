// One loadField call per field per request. generateMetadata, the layout's rail and the page each
// need the field, and for a live field (a point on Earth) loading it means reading several public
// services for seconds. React's cache() makes the three share one call for the request, whether or
// not loadField also dedupes calls that are still in flight. `_lib` is a private folder: not a route.
// Source: node_modules/next/dist/docs/01-app/01-getting-started/14-metadata-and-og-images.md
// ("Memoizing data requests": React's cache() shared by generateMetadata and the page).

import { cache } from "react";

import { loadField } from "@/lib/content";
import { getLocale } from "@/lib/i18n/server";

/** In the page's language (the [lang] root segment): Spanish text comes from data/i18n/es/. */
export const loadFieldOnce = cache(async (id: string) => loadField(id, await getLocale()));
