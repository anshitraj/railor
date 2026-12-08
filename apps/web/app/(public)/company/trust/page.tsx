import { PageHeader } from "../../../../components/marketing/page-header";
import { pageMetadata } from "../../../../lib/seo";

export const metadata = pageMetadata({
  title: "Trust, Methodology & Data Sources",
  description: "How Railor sources, timestamps and verifies exchange rates, transfer fees, KYC checklists and provider capabilities without guessing.",
  path: "/company/trust",
});

const H2 = "font-display text-[20px] font-semibold tracking-[-0.03em]";

export default function TrustPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <PageHeader eyebrow="Trust" title="How Railor handles claims, sources and your data." />

      <section className="flex flex-col gap-3">
        <h2 className={H2}>Where claims come from</h2>
        <p className="text-[14.5px] leading-relaxed text-[var(--color-muted)]">
          Railor reads published provider material — documentation, help centres, pricing pages,
          status pages, official announcements and public APIs — and normalizes it into a capability
          graph. Sources are fetched politely: robots policies and site terms are respected, rate
          limits are honoured, authentication boundaries are never crossed, and protections such as
          CAPTCHAs are never bypassed.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className={H2}>What a claim carries</h2>
        <p className="text-[14.5px] leading-relaxed text-[var(--color-muted)]">
          Every published capability points at an evidence record: source URL, source type, the time
          it was retrieved, the time it was last verified, an excerpt, and a confidence score.
          Confidence starts from the source type — an official API outranks a third-party blog — and
          decays with age, so a stale “supported” cannot outrank a fresh check.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className={H2}>What Railor will not do</h2>
        <ul className="flex flex-col gap-2 text-[14.5px] leading-relaxed text-[var(--color-muted)]">
          <li>• Infer a capability that no source states, or present a model&apos;s guess as verified.</li>
          <li>• Invent pricing, limits or coverage. Unpublished means “not published”, not zero.</li>
          <li>• Silently pick a winner when two sources conflict — both are shown and reviewed.</li>
          <li>• Claim to replace a regulated provider&apos;s KYC/KYB obligations.</li>
          <li>• Publish adoption metrics it has not measured.</li>
        </ul>
      </section>

      <section id="money" className="flex scroll-mt-24 flex-col gap-3">
        <h2 className={H2}>How Railor makes money</h2>
        <ul className="flex flex-col gap-2 text-[14.5px] leading-relaxed text-[var(--color-muted)]">
          <li>• Paid plans.</li>
          <li>• Partner links: some providers pay Railor when you sign up through our link. You pay the same price, and the page that sends you there says so.</li>
          <li>• Sponsored placements: a provider can pay to be labelled “Promoted” on a currency pair.</li>
          <li>• Neither one changes a price or the order of results. Providers that pay nothing are listed and ranked the same way.</li>
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className={H2}>Your workspace</h2>
        <p className="text-[14.5px] leading-relaxed text-[var(--color-muted)]">
          Corridors, monitors, readiness answers and API keys belong to your organization, not to an
          individual account. Authorization is enforced server-side on every route. API keys are
          stored as hashes; a live key is displayed once at creation and never again.
        </p>
      </section>

    </div>
  );
}
