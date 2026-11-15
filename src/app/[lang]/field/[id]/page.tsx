// Field workspace: the five views, chosen by ?view= (story by default).
//
// Two kinds of id share this route. Frozen fields (data/fields) are prerendered by
// generateStaticParams. Any other id, a live field (a point on Earth, src/lib/fieldId.ts), is
// rendered the first time it is asked for. That is the default for ids generateStaticParams did not
// return; the segment option that would switch it off is deliberately not used (and with Cache
// Components on it is not available at all).
// The server reads the public NASA and USDA services for a live field, which takes seconds: the
// Suspense fallback says so (FieldLoading), and a service that fails lands in error.tsx.
// Source: node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/02-route-segment-config/dynamicParams.md

import type { Metadata } from "next";
import { notFound, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";

import { AskView } from "@/components/ask/AskView";
import { CompareView } from "@/components/compare/CompareView";
import { Descent } from "@/components/globe/Descent";
import { MapView } from "@/components/map/MapView";
import { PlantView } from "@/components/plant/PlantView";
import { fieldInfo } from "@/components/shared/fieldMeta";
import { FieldLoading } from "@/components/shared/FieldLoading";
import { ViewSwitch } from "@/components/shared/ViewSwitch";
import { StoryView } from "@/components/story/StoryView";
import { loadFieldIndex, loadFieldScenarios, loadGlossary, loadMapLayers } from "@/lib/content";
import { getLocale, getT } from "@/lib/i18n/server";

import { loadFieldOnce } from "../_lib/loadFieldOnce";

export async function generateStaticParams() {
  const index = await loadFieldIndex();
  return index.map((f) => ({ id: f.id }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/field/[id]">): Promise<Metadata> {
  const { id } = await params;
  const t = await getT();
  try {
    const field = await loadFieldOnce(id);
    if (!field) return { title: t("pages.field.title") };
    const info = fieldInfo(field, await getLocale());
    // A live field has no name worth a tab title, only a place.
    return { title: info.live ? info.place : field.name };
  } catch (error) {
    // A public data service failed: the page itself shows the error, the title stays plain.
    unstable_rethrow(error);
    return { title: t("pages.field.title") };
  }
}

export default function FieldPage({ params }: PageProps<"/[lang]/field/[id]">) {
  // The field id is URL data: read it inside Suspense so navigation to a field is instant.
  return (
    <Suspense fallback={<FieldLoading />}>
      <FieldViews params={params} />
    </Suspense>
  );
}

async function FieldViews({ params }: Pick<PageProps<"/[lang]/field/[id]">, "params">) {
  const { id } = await params;
  const locale = await getLocale();
  const [field, index, glossary, scenarios, layers] = await Promise.all([
    loadFieldOnce(id),
    loadFieldIndex(locale),
    loadGlossary(locale),
    loadFieldScenarios(id),
    loadMapLayers(locale),
  ]);
  if (!field) notFound();

  return (
    <>
      <Descent field={{ id: field.id, name: field.name, county: field.county, acres: field.acres, lat: field.lat, lon: field.lon }} />
      <ViewSwitch
        views={{
          story: <StoryView field={field} glossary={glossary} />,
          compare: <CompareView field={field} scenarios={scenarios} glossary={glossary} />,
          plant: <PlantView field={field} glossary={glossary} />,
          ask: <AskView field={field} />,
          map: <MapView field={field} fields={index} layers={layers} glossary={glossary} />,
        }}
      />
    </>
  );
}
