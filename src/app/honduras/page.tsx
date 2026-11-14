// /honduras: "Where it goes next". The same method for maize growers in Choluteca, Honduras,
// rendered from the frozen file data/fields/choluteca.json (offline; no live calls).

import type { Metadata } from "next";
import Link from "next/link";

import { HondurasView } from "@/components/honduras/HondurasView";
import { buttonClass } from "@/components/shared/Button";
import { Footer } from "@/components/shared/Footer";
import { Header } from "@/components/shared/Header";
import { EmptyState } from "@/components/shared/States";
import { loadField, loadGlossary, type LoadedField } from "@/lib/content";
import type { Glossary } from "@/lib/types";

export const metadata: Metadata = {
  title: "Where it goes next: Honduras",
  description:
    "The same method as Exo Crop's Charlotte-area product, with coarser data, for maize growers in Choluteca, Honduras.",
};

async function load(): Promise<{ field: LoadedField | null; glossary: Glossary }> {
  try {
    const field = await loadField("choluteca");
    if (!field) return { field: null, glossary: {} };
    return { field, glossary: await loadGlossary() };
  } catch {
    // Invalid JSON in the data file: show the empty state rather than a crash.
    return { field: null, glossary: {} };
  }
}

export default async function Page() {
  const { field, glossary } = await load();

  return (
    <>
      <Header />
      {field ? (
        <HondurasView field={field} glossary={glossary} />
      ) : (
        <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col items-start gap-6 px-8 py-16">
          <h1 className="text-[48px]">Where Exo Crop goes next</h1>
          <EmptyState className="max-w-2xl">
            The Honduras data file (data/fields/choluteca.json) is missing or could not be read, so there is nothing
            to show here yet. The Charlotte-area fields still work.
          </EmptyState>
          <Link href="/" className={buttonClass("primary", "md", "text-paper!")}>
            Find your field
          </Link>
        </main>
      )}
      <Footer>
        <p>
          Honduras figures are a coarser estimate with no field-level crop history. Check them with your local
          extension technician.
        </p>
      </Footer>
    </>
  );
}
