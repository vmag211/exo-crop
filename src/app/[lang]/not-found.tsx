import Link from "next/link";

import { buttonClass } from "@/components/shared/Button";
import { Footer } from "@/components/shared/Footer";
import { Header } from "@/components/shared/Header";
import { PlanetArt } from "@/components/shared/Wordmark";
import { getT } from "@/lib/i18n/server";

export default async function NotFound() {
  const t = await getT();
  return (
    <>
      <Header />
      <main className="relative flex min-h-[640px] flex-1 items-center overflow-hidden">
        <PlanetArt className="pointer-events-none absolute right-8 top-1/2 size-[600px] -translate-y-1/2" />
        <div className="relative mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8 py-16 md:py-28">
          <div className="max-w-2xl">
            <p className="eyebrow">{t("pages.notFound.eyebrow")}</p>
            <h1 className="mt-5 text-h1">{t("pages.notFound.title")}</h1>
            <p className="mt-5 max-w-xl text-lede text-loam-2">{t("pages.notFound.body")}</p>
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <Link href="/" className={buttonClass("primary", "lg")}>
                {t("pages.notFound.findField")}
              </Link>
              <Link href="/honduras" className={buttonClass("secondary", "lg")}>
                {t("pages.notFound.honduras")}
              </Link>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
