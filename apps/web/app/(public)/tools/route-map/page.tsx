import Link from "next/link";
import { ProviderGlobe } from "../../../../components/marketing/home/provider-globe";
import { pageMetadata } from "../../../../lib/seo";

export const metadata = pageMetadata({
  title: "Global payment route map",
  description: "Find payment providers by city and compare transfers between two markets.",
  path: "/tools/route-map",
});

export default function RouteMap() {
  return <>
    <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-[clamp(30px,4vw,52px)] leading-tight">Explore payment routes</h1>
      <Link href="/coverage" className="font-semibold underline underline-offset-4">View country coverage</Link>
    </header>
    <div className="rounded-3xl bg-[var(--color-ink)] p-4 md:p-10"><ProviderGlobe /></div>
  </>;
}
