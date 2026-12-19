import { billingRegion } from "../../../lib/billing/region";
import { offerFor } from "@railor/database/catalog";
import Link from "next/link";
import { PageHeader } from "../../../components/marketing/page-header";
import { PlanCards } from "../../../components/plans/plan-cards";
import { getSession } from "../../../lib/auth";
import { getEntitlement } from "../../../lib/entitlements";
import { availableMethods } from "../../../lib/billing/config";
import { PLAN_PRICES, type PaidPlan, PAID_PLANS } from "../../../lib/plans";
import { pageMetadata } from "../../../lib/seo";
import { PRICING_ANSWERS, PRICING_SUMMARY } from "../../../lib/pricing-answers";
import { JsonLd } from "../../../components/seo/json-ld";
import { faqJsonLd } from "../../../lib/seo-schema";

export const metadata = pageMetadata({
  markdown: true,
  title: "Pricing & Plans",
  description: PRICING_SUMMARY,
  path: "/pricing",
});
export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const region = await billingRegion();
  const session = await getSession().catch(() => null);
  const current = session?.organization ? (await getEntitlement(session.organization.id).catch(() => null))?.plan : undefined;
  const forSale = PAID_PLANS.filter((tier) => { const methods = availableMethods("plan", tier, offerFor(tier, region).currency); return methods.card || methods.usdc; });
  return (
    <div className="flex flex-col gap-10">
      <PageHeader eyebrow="Pricing" title="Choose your Railor plan">
        <p>Compare what actually arrives through every provider without paying or signing in. {forSale.length ? "Paid plans add higher alert limits, saved routes and API volume." : "Paid plans adding higher alert limits, saved routes and API volume are coming soon."}</p>
      </PageHeader>
      <PlanCards region={region} current={current} forSale={forSale} action={(tier) => {
        if (tier === "free") return <Link href={session ? "/app/prices" : "/login?intent=start"}>{session ? "Compare prices" : "Start free"}</Link>;
        if (tier === "developer") return <Link href={session ? "/app/developers" : "/login?intent=start"}>Get a free API key</Link>;
        if (tier === "enterprise") return <Link href="/contact?topic=enterprise">Contact sales ↗</Link>;
        if (!forSale.includes(tier as PaidPlan)) return <button type="button" disabled>Coming soon</button>;
        return <Link href={session ? "/app/upgrade" : "/login?intent=start&next=%2Fapp%2Fupgrade"}>Get {PLAN_PRICES[tier as PaidPlan].name}</Link>;
      }} />
      <section className="mx-auto w-full max-w-3xl pb-8">
        <JsonLd data={faqJsonLd(PRICING_ANSWERS)} />
        <h2 className="mb-3 text-2xl font-semibold tracking-tight">Pricing questions</h2>
        {PRICING_ANSWERS.map(({ q, a }) => (
          <details key={q} className="border-t border-[var(--color-line)] py-4">
            <summary className="cursor-pointer font-medium">{q}</summary>
            <p className="pt-2 leading-relaxed text-[var(--color-muted)]">{a}</p>
          </details>
        ))}
        <div className="flex flex-wrap gap-5 pt-4 text-sm underline underline-offset-4">
          <a href="/markdown/pricing.md" type="text/markdown">Pricing in Markdown</a>
          <Link href="/docs/api">API limits</Link>
          <a href="https://pay.railor.xyz/pricing">Railor Pay fees ↗</a>
        </div>
      </section>
    </div>
  );
}
