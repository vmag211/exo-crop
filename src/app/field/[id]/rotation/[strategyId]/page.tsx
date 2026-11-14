// One rotation, explained: /field/[id]/rotation/[strategyId]. Prerendered for every strategy of
// every demo field (generateStaticParams). The active what-if (?scenario=) is read on the client
// inside the sheet, so this page stays static.

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { RotationSheet } from "@/components/rotation/RotationSheet";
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

export default async function RotationPage({ params }: PageProps<"/field/[id]/rotation/[strategyId]">) {
  const { id, strategyId } = await params;
  const [field, glossary, scenarios] = await Promise.all([loadField(id), loadGlossary(), loadFieldScenarios(id)]);
  const strategy = field?.strategies.find((s) => s.id === strategyId);
  if (!field || !strategy) notFound();
  return <RotationSheet field={field} strategy={strategy} glossary={glossary} scenarios={scenarios} />;
}
