// Field workspace shell: slim header, fixed 240 px left rail, main panel (content max 1100 px).

import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FieldLocator } from "@/components/shared/FieldLocator";
import { Footer } from "@/components/shared/Footer";
import { formatAcres } from "@/components/shared/format";
import { Header } from "@/components/shared/Header";
import { RailNav, RailNavList } from "@/components/shared/RailNav";
import { loadField } from "@/lib/content";

export default function FieldLayout({ children, params }: LayoutProps<"/field/[id]">) {
  return (
    <>
      <Header />
      <div className="mx-auto flex w-full max-w-[1600px] flex-1">
        <aside className="sticky top-16 flex h-[calc(100vh-4rem)] w-60 shrink-0 flex-col gap-6 overflow-y-auto border-r border-line px-4 py-6">
          {/* The field id is URL data: read it inside Suspense so the shell is instant. */}
          <Suspense fallback={<p className="px-1 text-[13px] text-muted">Your field</p>}>
            <Rail params={params} />
          </Suspense>
        </aside>
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-10 py-8 outline-none">
          <div className="mx-auto w-full max-w-[1100px]">{children}</div>
        </main>
      </div>
      <Footer />
    </>
  );
}

async function Rail({ params }: Pick<LayoutProps<"/field/[id]">, "params">) {
  const { id } = await params;
  const field = await loadField(id);
  if (!field) notFound();
  const acres = formatAcres(field.acres);

  return (
    <>
      <div className="px-1">
        <p className="text-[13px] text-muted">Your field</p>
        <p className="mt-0.5 font-display text-[19px] font-semibold leading-snug tracking-tight">{field.name}</p>
        <p className="mt-1 text-[14px] text-loam-2">
          {field.county}
          {acres ? ` · ${acres}` : ""}
        </p>
      </div>
      <div className="overflow-hidden rounded-control border border-line bg-paper">
        <FieldLocator lat={field.lat} lon={field.lon} label={`${field.name}, located in ${field.county}`} size={206} />
      </div>
      <Suspense fallback={<RailNavList fieldId={field.id} active={null} />}>
        <RailNav fieldId={field.id} />
      </Suspense>
      {field._meta?.mock ? (
        <p className="mt-auto rounded-control border border-dashed border-line px-3 py-2.5 text-[13px] leading-snug text-muted">
          Sample values: the numbers for this field are placeholders until the real satellite figures are added.
        </p>
      ) : null}
    </>
  );
}
