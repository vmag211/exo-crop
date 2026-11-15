// One rotation, explained: /field/[id]/rotation/[strategyId]. Prerendered for every strategy of
// every demo field (generateStaticParams). A live field (a point on Earth, src/lib/fieldId.ts) is
// rendered the first time it is asked for (the default for ids generateStaticParams did not return;
// the segment option that would switch that off is deliberately not used). The active what-if
// (?scenario=) is read on the client inside the sheet, so this page stays static.

import type { Metadata } from "next";
import { notFound, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";

import { RotationLoading } from "@/components/rotation/RotationLoading";
import { RotationSheet } from "@/components/rotation/RotationSheet";
import { fieldInfo } from "@/components/shared/fieldMeta";
import { loadField, loadFieldIndex, loadFieldScenarios, loadGlossary } from "@/lib/content";
import { getLocale, getT } from "@/lib/i18n/server";

import { loadFieldOnce } from "../../../_lib/loadFieldOnce";

export async function generateStaticParams() {
  const index = await loadFieldIndex();
  const fields = await Promise.all(index.map((f) => loadField(f.id)));
  return fields.flatMap((f) => (f ? f.strategies.map((s) => ({ id: f.id, strategyId: s.id })) : []));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/field/[id]/rotation/[strategyId]">): Promise<Metadata> {
  const { id, strategyId } = await params;
  const t = await getT();
  const locale = await getLocale();
  try {
    const field = await loadFieldOnce(id);
    const strategy = field?.strategies.find((s) => s.id === strategyId);
    if (!field || !strategy) return { title: t("rotation.meta.title") };
    const info = fieldInfo(field, locale);
    return { title: `${strategy.name}: ${info.live ? info.place : field.name}`, description: strategy.summary };
  } catch (error) {
    // A public data service failed: the page itself shows the error, the title stays plain.
    unstable_rethrow(error);
    return { title: t("rotation.meta.title") };
  }
}

export default function RotationPage({ params }: PageProps<"/[lang]/field/[id]/rotation/[strategyId]">) {
  // The ids are URL data: read them inside Suspense so opening a rotation is instant.
  return (
    <Suspense fallback={<RotationLoading />}>
      <Rotation params={params} />
    </Suspense>
  );
}

async function Rotation({ params }: Pick<PageProps<"/[lang]/field/[id]/rotation/[strategyId]">, "params">) {
  const { id, strategyId } = await params;
  const [field, glossary, scenarios] = await Promise.all([loadFieldOnce(id), loadGlossary(await getLocale()), loadFieldScenarios(id)]);
  const strategy = field?.strategies.find((s) => s.id === strategyId);
  if (!field || !strategy) notFound();
  return <RotationSheet field={field} strategy={strategy} glossary={glossary} scenarios={scenarios} />;
}
