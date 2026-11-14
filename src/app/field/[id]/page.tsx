// Field workspace: the five views, chosen by ?view= (story by default).

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AskView } from "@/components/ask/AskView";
import { CompareView } from "@/components/compare/CompareView";
import { Descent } from "@/components/globe/Descent";
import { MapView } from "@/components/map/MapView";
import { PlantView } from "@/components/plant/PlantView";
import { LoadingState } from "@/components/shared/States";
import { ViewSwitch } from "@/components/shared/ViewSwitch";
import { StoryView } from "@/components/story/StoryView";
import { loadField, loadFieldIndex, loadFieldScenarios, loadGlossary, loadMapLayers } from "@/lib/content";

export async function generateStaticParams() {
  const index = await loadFieldIndex();
  return index.map((f) => ({ id: f.id }));
}

export async function generateMetadata({ params }: PageProps<"/field/[id]">): Promise<Metadata> {
  const { id } = await params;
  const field = await loadField(id);
  return { title: field?.name ?? "Field" };
}

export default function FieldPage({ params }: PageProps<"/field/[id]">) {
  // The field id is URL data: read it inside Suspense so navigation to a field is instant.
  return (
    <Suspense fallback={<LoadingState label="Opening your field" className="py-10" />}>
      <FieldViews params={params} />
    </Suspense>
  );
}

async function FieldViews({ params }: Pick<PageProps<"/field/[id]">, "params">) {
  const { id } = await params;
  const [field, index, glossary, scenarios, layers] = await Promise.all([
    loadField(id),
    loadFieldIndex(),
    loadGlossary(),
    loadFieldScenarios(id),
    loadMapLayers(),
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
