// /account: "My fields". The page itself is static: the title, the words and the list of sample fields (so a
// saved sample field can show its name and place). Who is signed in, and what they saved, is read in the
// browser by <AccountView>, after the page has loaded. Nothing here touches the account service, so the page
// stays prerendered and works with no account, offline, or with saving not set up.

import type { Metadata } from "next";

import { AccountView } from "@/components/auth/account/AccountView";
import type { KnownField } from "@/components/auth/account/describe";
import { regionName } from "@/components/shared/fieldMeta";
import { Footer } from "@/components/shared/Footer";
import { Header } from "@/components/shared/Header";
import { loadFieldIndex } from "@/lib/content";
import { getLocale, getT } from "@/lib/i18n/server";
import type { FieldIndex } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("auth.meta.account.title"),
    description: t("auth.meta.account.description"),
    // A private page: it has nothing to show a search engine.
    robots: { index: false, follow: false },
  };
}

export default async function AccountPage() {
  const locale = await getLocale();
  const t = await getT();

  // The sample fields, as plain strings the browser can use. If the list cannot be read, the page still works:
  // a saved sample field then shows its id instead of its name.
  let index: FieldIndex = [];
  try {
    index = await loadFieldIndex(locale);
  } catch {
    index = [];
  }
  const known: KnownField[] = index.map((summary) => ({
    id: summary.id,
    name: summary.name,
    place: summary.county || [summary.admin, summary.country].filter(Boolean).join(", "),
    region: regionName(summary.region ?? "piedmont", locale),
  }));

  return (
    <>
      <Header />
      <main id="main" className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-14 sm:px-6 lg:px-8">
        <p className="eyebrow">{t("auth.account.eyebrow")}</p>
        <h1 className="mt-3 text-h1">{t("auth.account.title")}</h1>
        <p className="mt-4 max-w-2xl text-lede text-loam-2">{t("auth.account.lede")}</p>
        <div className="mt-10">
          <AccountView known={known} />
        </div>
      </main>
      <Footer />
    </>
  );
}
