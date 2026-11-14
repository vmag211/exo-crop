// Welcome: find your field. Owned by the Welcome group: this is the foundation stub.

import { Footer } from "@/components/shared/Footer";
import { Header } from "@/components/shared/Header";
import { Placeholder } from "@/components/shared/Placeholder";

export default function WelcomePage() {
  return (
    <>
      <Header changeField={false} />
      <main className="mx-auto w-full max-w-[1600px] flex-1 px-8 py-10">
        <Placeholder name="Welcome: find your field" />
      </main>
      <Footer />
    </>
  );
}
