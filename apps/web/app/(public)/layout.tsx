import { headers } from "next/headers";
import { onQuota, staticDuringOutage } from "../../lib/public-availability";
import { ServiceNotice } from "../../components/service-notice";
import { ensureMigrated } from "@railor/database";
import { PublicHeader } from "../../components/marketing/public-header";
import { MarketingFooter } from "../../components/marketing/footer";

export const dynamic = "force-dynamic";

/** Shell for every public page that isn't the homepage. */
export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const available = await ensureMigrated().then(() => true, onQuota(false));
  const path = available ? "" : (await headers()).get("x-railor-path") ?? "";

  return (
    <>
      <PublicHeader unavailable={!available} />
      <main id="main" className="mx-auto w-[min(1280px,calc(100%-2rem))] py-4 sm:py-7 lg:py-10">
        {available || staticDuringOutage(path) ? children : <ServiceNotice prices={path === "/prices"} />}
      </main>
      <MarketingFooter />
    </>
  );
}
