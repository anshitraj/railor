import { ensureMigrated } from "@railor/database";
import { PublicHeader } from "../../components/marketing/public-header";
import { MarketingFooter } from "../../components/marketing/footer";

export const dynamic = "force-dynamic";

/** Shell for every public page that isn't the homepage. */
export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  await ensureMigrated();

  return (
    <>
      <PublicHeader />
      <main id="main" className="mx-auto w-[min(1280px,calc(100%-2rem))] py-4 sm:py-7 lg:py-10">
        {children}
      </main>
      <MarketingFooter />
    </>
  );
}
