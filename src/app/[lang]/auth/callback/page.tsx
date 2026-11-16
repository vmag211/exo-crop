// /auth/callback: where the emailed sign-in link lands. A server page with no account code in it: the
// client piece below finishes the sign-in in the browser. Kept out of search results.
// The query string (?next=...) is URL data, so it is read inside <Suspense>; the fallback is the same
// "Signing you in" screen.

import type { Metadata } from "next";
import { Suspense } from "react";

import { CallbackFallback, CallbackView } from "@/components/auth/CallbackView";
import { Footer } from "@/components/shared/Footer";
import { Header } from "@/components/shared/Header";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("auth.meta.callback.title"), robots: { index: false, follow: false } };
}

export default function Page() {
  return (
    <>
      <Header changeField={false} />
      <main id="main" className="mx-auto flex min-h-[480px] w-full max-w-xl flex-1 flex-col justify-center px-8 py-24">
        <Suspense fallback={<CallbackFallback />}>
          <CallbackView />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
