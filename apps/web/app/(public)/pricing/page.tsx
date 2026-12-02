import Link from "next/link";
import { PageHeader } from "../../../components/marketing/page-header";
import { PlanCards } from "../../../components/plans/plan-cards";
import { getSession } from "../../../lib/auth";
import { getEntitlement } from "../../../lib/entitlements";
import { pageMetadata } from "../../../lib/seo";

export const metadata = pageMetadata({
  title: "Pricing & Plans",
  description: "Comparing what arrives across 109 countries is free. Paid plans from $2.99/month are coming soon.",
  path: "/pricing",
});
export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const session = await getSession().catch(() => null);
  const current = session?.organization ? (await getEntitlement(session.organization.id).catch(() => null))?.plan : undefined;
  return (
    <div className="flex flex-col gap-10">
      <PageHeader eyebrow="Pricing" title="Checking prices is free. Watching them costs less than a coffee.">
        <p>Compare what actually arrives through every provider without paying or signing in. Paid plans adding higher alert limits, saved routes and API volume are coming soon.</p>
      </PageHeader>
      <PlanCards current={current} action={(tier) => {
        if (tier === "free") return <Link href={session ? "/app/prices" : "/login?intent=start"}>{session ? "Compare prices" : "Start free"}</Link>;
        return <button type="button" disabled>Coming soon</button>;
      }} />
    </div>
  );
}
