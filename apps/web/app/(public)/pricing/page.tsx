import Link from "next/link";
import { PageHeader } from "../../../components/marketing/page-header";
import { PlanCards } from "../../../components/plans/plan-cards";
import { getSession } from "../../../lib/auth";
import { getEntitlement } from "../../../lib/entitlements";
import { availableMethods } from "../../../lib/billing/config";
import { contactEmail } from "../../../lib/security";
import { PLAN_PRICES, type PaidPlan, PAID_PLANS } from "../../../lib/plans";
import { pageMetadata } from "../../../lib/seo";
import { COUNTRY_PAGE_COUNT } from "../../../lib/coverage-counts";

export const metadata = pageMetadata({
  title: "Pricing & Plans",
  description: `Comparing what arrives across ${COUNTRY_PAGE_COUNT} countries is free. Personal is $2.99 a month, Business $49, and API comparisons $0.005 each.`,
  path: "/pricing",
});
export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const session = await getSession().catch(() => null);
  const current = session?.organization ? (await getEntitlement(session.organization.id).catch(() => null))?.plan : undefined;
  const forSale = PAID_PLANS.filter((tier) => { const methods = availableMethods("plan", tier); return methods.card || methods.usdc; });
  return (
    <div className="flex flex-col gap-10">
      <PageHeader eyebrow="Pricing" title="Checking prices is free. Watching them costs less than a coffee.">
        <p>Compare what actually arrives through every provider without paying or signing in. {forSale.length ? "Paid plans add higher alert limits, saved routes and API volume." : "Paid plans adding higher alert limits, saved routes and API volume are coming soon."}</p>
      </PageHeader>
      <PlanCards current={current} forSale={forSale} action={(tier) => {
        if (tier === "free") return <Link href={session ? "/app/prices" : "/login?intent=start"}>{session ? "Compare prices" : "Start free"}</Link>;
        if (tier === "developer") return <Link href={session ? "/app/developers" : "/login?intent=start"}>Get an API key</Link>;
        if (tier === "enterprise") {
          const email = contactEmail();
          return email ? <a href={`mailto:${email}?subject=Railor%20Enterprise`}>Contact us</a> : <button type="button" disabled>Contact opening soon</button>;
        }
        if (!forSale.includes(tier as PaidPlan)) return <button type="button" disabled>Coming soon</button>;
        return <Link href={session ? "/app/upgrade" : "/login?intent=start"}>Get {PLAN_PRICES[tier as PaidPlan].name}</Link>;
      }} />
    </div>
  );
}
