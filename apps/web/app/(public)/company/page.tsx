import Link from "next/link";
import { Card } from "@railor/ui";
import { PageHeader } from "../../../components/marketing/page-header";
import { NAME_DISAMBIGUATION, pageMetadata } from "../../../lib/seo";
import { COUNTRY_PAGE_COUNT } from "../../../lib/coverage-counts";

export const metadata = pageMetadata({
  title: "About Railor",
  description: `What is Railor (railor.xyz)? A price comparison for international money transfers and stablecoin cash-outs: fees, exchange rates and what actually arrives, across ${COUNTRY_PAGE_COUNT} countries.`,
  path: "/company",
});

export default function CompanyPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <PageHeader eyebrow="What is Railor?" title="Railor compares what it really costs to send money abroad, and shows you the cheapest way.">
        <p>
          Railor (railor.xyz) is a price comparison for international money transfers and
          stablecoin cash-outs. Banks, transfer apps and exchanges each charge a fee and add their
          own margin to the exchange rate. Railor puts them side by side, so you see the fee, the
          rate and what actually arrives before you send. Think of it as Skyscanner for money.
        </p>
        <p>
          Every price shows where it came from and when it was checked. Railor isn’t a bank or a
          payment provider and never holds your money; you finish the transfer with the provider
          you choose.
        </p>
        <p>{NAME_DISAMBIGUATION}</p>
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ["Normalized", "One schema across countries, entities, assets, networks, products, requirements and limits."],
          ["Evidenced", "Source, retrieval time, verification time and a decaying confidence score on every claim."],
          ["Monitored", "Snapshots and diffs, with material changes held for human review."],
        ].map(([title, body]) => (
          <Card key={title} className="flex flex-col gap-1.5 p-5">
            <p className="font-display text-[16px] font-semibold tracking-[-0.02em]">{title}</p>
            <p className="text-[13px] leading-relaxed text-[var(--color-muted)]">{body}</p>
          </Card>
        ))}
      </div>

      <Card className="flex flex-col gap-3 bg-[var(--color-lavender)] p-6">
        <p className="text-[16px] font-medium text-[var(--color-purple-deep)]">
          It is better for Railor to say “unknown” than to confidently provide incorrect financial
          infrastructure information.
        </p>
        <p className="text-[13.5px] text-[var(--color-ink-soft)]">
          That principle outranks every other product decision here, including the ones that would
          make a demo look better.
        </p>
        <Link href="/company/trust" className="text-[13.5px] font-medium text-[var(--color-purple)]">
          How we handle data and claims →
        </Link>
      </Card>
    </div>
  );
}
