// /honduras: the sample case. The same method as the Charlotte-area fields, with coarser data, for
// maize growers in Choluteca, Honduras, rendered from the frozen file data/fields/choluteca.json
// (offline; no live calls). If the file is missing or broken the page says so instead of crashing.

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
  title: "Honduras sample case",
  description:
    "The same method as Exo Crop's Charlotte-area fields, with coarser data: what NASA satellites show over a maize plot in Choluteca, Honduras, and three ways to farm it.",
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
        <main id="main" className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col items-start gap-6 px-4 sm:px-6 lg:px-8 py-20">
          <h1 className="text-h1">The Honduras sample case</h1>
          <EmptyState className="max-w-2xl">
            We could not load the Honduras figures, so there is nothing to show here yet. The Charlotte-area fields still
            work.
          </EmptyState>
          <Link href="/" className={buttonClass("primary", "md")}>
            Find your field
          </Link>
        </main>
      )}
      <Footer>
        <p>
          Honduras figures are a coarser estimate with no field-level crop history. Check them with your local extension
          technician.
        </p>
      </Footer>
    </>
  );
}
