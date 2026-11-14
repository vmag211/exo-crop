import Link from "next/link";

import { buttonClass } from "@/components/shared/Button";
import { Footer } from "@/components/shared/Footer";
import { Header } from "@/components/shared/Header";

export default function NotFound() {
  return (
    <>
      <Header />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start justify-center gap-4 px-8 py-20">
        <h1 className="text-4xl">We could not find that page.</h1>
        <p className="text-loam-2">
          The field or page may not have been analysed yet. The example fields show everything Exo Crop does.
        </p>
        <Link href="/" className={buttonClass("primary")}>
          Find your field
        </Link>
      </main>
      <Footer />
    </>
  );
}
