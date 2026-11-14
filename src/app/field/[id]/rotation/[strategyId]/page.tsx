// One rotation, explained. Owned by the Rotation sheet group: this is the foundation stub.

import { notFound } from "next/navigation";

import { RotationSheet } from "@/components/rotation/RotationSheet";
import { loadField, loadFieldIndex, loadGlossary } from "@/lib/content";

export async function generateStaticParams() {
  const index = await loadFieldIndex();
  const fields = await Promise.all(index.map((f) => loadField(f.id)));
  return fields.flatMap((f) => (f ? f.strategies.map((s) => ({ id: f.id, strategyId: s.id })) : []));
}

export default async function RotationPage({ params }: PageProps<"/field/[id]/rotation/[strategyId]">) {
  const { id, strategyId } = await params;
  const [field, glossary] = await Promise.all([loadField(id), loadGlossary()]);
  const strategy = field?.strategies.find((s) => s.id === strategyId);
  if (!field || !strategy) notFound();
  return <RotationSheet field={field} strategy={strategy} glossary={glossary} />;
}
