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
import { getLocale, getT } from "@/lib/i18n/server";
import type { Glossary } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("honduras.page.meta.title"), description: t("honduras.page.meta.description") };
}

async function load(): Promise<{ field: LoadedField | null; glossary: Glossary }> {
  try {
    const field = await loadField("choluteca", await getLocale());
    if (!field) return { field: null, glossary: {} };
    return { field, glossary: await loadGlossary(await getLocale()) };
  } catch {
    // Invalid JSON in the data file: show the empty state rather than a crash.
    return { field: null, glossary: {} };
  }
}

export default async function Page() {
  const t = await getT();
  const { field, glossary } = await load();

  return (
    <>
      <Header />
      {field ? (
        <HondurasView field={field} glossary={glossary} />
      ) : (
        <main id="main" className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col items-start gap-6 px-4 sm:px-6 lg:px-8 py-20">
          <h1 className="text-h1">{t("honduras.page.empty.title")}</h1>
          <EmptyState className="max-w-2xl">{t("honduras.page.empty.body")}</EmptyState>
          <Link href="/" className={buttonClass("primary", "md")}>
            {t("honduras.page.find")}
          </Link>
        </main>
      )}
      <Footer>
        <p>{t("honduras.page.footer")}</p>
      </Footer>
    </>
  );
}
