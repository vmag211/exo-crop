// One rotation, explained: /field/[id]/rotation/[strategyId]. Prerendered for every strategy of
// every demo field (generateStaticParams). The active what-if (?scenario=) is read on the client
// inside the sheet, so this page stays static.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { RotationSheet } from "@/components/rotation/RotationSheet";
import { LoadingState } from "@/components/shared/States";
import { loadField, loadFieldIndex, loadFieldScenarios, loadGlossary } from "@/lib/content";

export async function generateStaticParams() {
  const index = await loadFieldIndex();
  const fields = await Promise.all(index.map((f) => loadField(f.id)));
  return fields.flatMap((f) => (f ? f.strategies.map((s) => ({ id: f.id, strategyId: s.id })) : []));
}

export async function generateMetadata({ params }: PageProps<"/field/[id]/rotation/[strategyId]">): Promise<Metadata> {
  const { id, strategyId } = await params;
  const field = await loadField(id);
  const strategy = field?.strategies.find((s) => s.id === strategyId);
  if (!field || !strategy) return { title: "Rotation" };
  return { title: `${strategy.name}: ${field.name}`, description: strategy.summary };
}

export default function RotationPage({ params }: PageProps<"/field/[id]/rotation/[strategyId]">) {
  // The ids are URL data: read them inside Suspense so opening a rotation is instant.
  return (
    <Suspense fallback={<LoadingState label="Opening this rotation" className="py-10" />}>
      <Rotation params={params} />
    </Suspense>
  );
}

async function Rotation({ params }: Pick<PageProps<"/field/[id]/rotation/[strategyId]">, "params">) {
  const { id, strategyId } = await params;
  const [field, glossary, scenarios] = await Promise.all([loadField(id), loadGlossary(), loadFieldScenarios(id)]);
  const strategy = field?.strategies.find((s) => s.id === strategyId);
  if (!field || !strategy) notFound();
  return <RotationSheet field={field} strategy={strategy} glossary={glossary} scenarios={scenarios} />;
}
