// /signin: the optional account. Plain words about what an account keeps (and that nothing needs one),
// then the magic-link form. This server page renders only copy; the form is a client piece that reads
// ?next= inside <Suspense> and talks to the account service from event handlers, so nothing
// account-related runs on the server and the page stays prerenderable. Not for search engines.

import type { Metadata } from "next";
import { Suspense } from "react";

import { SignInForm, SignInFormFallback } from "@/components/auth/SignInForm";
import { Footer } from "@/components/shared/Footer";
import { Header } from "@/components/shared/Header";
import { Icon, type IconName } from "@/components/shared/Icon";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("auth.meta.signin.title"),
    description: t("auth.meta.signin.description"),
    robots: { index: false, follow: false },
  };
}

export default async function Page() {
  const t = await getT();
  const keeps: { icon: IconName; text: string }[] = [
    { icon: "field", text: t("auth.signin.keeps.fields") },
    { icon: "compare", text: t("auth.signin.keeps.compare") },
    { icon: "calendar", text: t("auth.signin.keeps.plant") },
  ];

  return (
    <>
      <Header />
      <main id="main" className="flex-1">
        <div className="mx-auto w-full max-w-[1600px] px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:gap-16">
            <div className="max-w-2xl">
              <p className="eyebrow">{t("auth.signin.eyebrow")}</p>
              <h1 className="mt-5 text-h1">{t("auth.signin.title")}</h1>
              <p className="mt-5 max-w-xl text-lede text-loam-2">{t("auth.signin.lede")}</p>

              <h2 className="mt-10 text-h3">{t("auth.signin.keepsTitle")}</h2>
              <ul className="mt-5 space-y-4">
                {keeps.map((item) => (
                  <li key={item.icon} className="flex items-start gap-3">
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-teal-soft text-teal">
                      <Icon name={item.icon} />
                    </span>
                    <span className="max-w-xl pt-1 text-base text-loam">{item.text}</span>
                  </li>
                ))}
              </ul>

              <p className="mt-8 max-w-xl text-base text-loam-2">{t("auth.signin.noPassword")}</p>
            </div>

            <Suspense fallback={<SignInFormFallback />}>
              <SignInForm />
            </Suspense>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
