"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { PriceRow, PricePromotions } from "@railor/core";
import { Flag, currencyFlagCode } from "@railor/ui";
import { ArrowDownUp, ArrowRight, ArrowUpRight, CodeXml, Gift } from "lucide-react";
import { CostBreakdown } from "../price/cost-breakdown";
import { PricingMethodologyCard, type MethodologySourceItem } from "../price/pricing-methodology-card";
import { buildOverviewJourney } from "../../lib/overview-journey";
import { isUnquotedFxSpread } from "../../lib/fee-level";
import { priceSourceTime } from "../../lib/connection-navigation";
import { providerFacts } from "../../lib/provider-facts";
import styles from "./price-check.module.css";

type Offer = PricePromotions["offers"][number];
const offerEnds = (offer: Offer) => offer.endsAt ? `Ends ${new Date(offer.endsAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}` : null;

export function ProviderOverview({ guest, row, from, to, method, receiving, amount, reference, complete, isPartialRef,
  offer, profile, isPremium, sourceLabel, sourceTime, checked, webEvidence, onViewFees }: {
  guest?: boolean; row: PriceRow; from: string; to: string; method: string | null; receiving: boolean; amount: number;
  reference: { rate: number; source: string; observedAt: string } | null; complete: boolean; isPartialRef: boolean;
  offer?: Offer; profile?: string; isPremium: boolean; sourceLabel: string; sourceTime: string;
  checked: ReactNode; webEvidence: ReactNode; onViewFees: () => void;
}) {
  const assessment = row.profileAssessment;
  const payment = assessment?.payment;
  const facts = providerFacts(row.providerSlug, { from, to, profile });
  const providerName = row.providerName.split(" · ")[0]!;
  const overviewJourney = buildOverviewJourney({
    row,
    from,
    to,
    fundingMethod: method,
    receiving,
  });
  // Every source for this provider is listed once in the premium methodology card.
  const kyc = assessment?.kyc;
  const providerSources = Array.from(new Map([
    ...(assessment?.sources ?? []),
    ...(kyc ? [{ label: `${providerName} · KYC documents`, url: kyc.documentsUrl }, ...(kyc.approvalTime ? [{ label: `${providerName} · KYC approval time`, url: kyc.approvalTime.url }] : [])] : []),
    ...(facts ? [...(facts.fees?.sources ?? []), ...(facts.limits?.sources ?? []), ...(facts.tax?.sources ?? []), ...(facts.delivery?.sources ?? []), ...(facts.paperwork?.sources ?? [])] : []),
  ].map(source => [source.url, source])).values());
  const methodologySources: MethodologySourceItem[] = [
    ...(row.source.url ? [{ label: row.source.label, url: row.source.url }] : []),
    ...(row.rateSource ? [{ label: row.rateSource.label, url: row.rateSource.url, sublabel: priceSourceTime(row.rateSource.observedAt, "reference") }] : []),
    ...(payment
      ? ([
          ["Delivery timing", payment.delivery],
          ["Remittance proof", payment.receipt],
          ["Tax on provider fees", payment.feeTax],
          ["Export GST and LUT", payment.exportTax],
        ] as const).flatMap(([label, fact]) => (fact ? [{ label, url: fact.url }] : []))
      : []),
    ...providerSources.map((source) => ({ label: source.label, url: source.url })),
  ];
  const midMarketSourceText = reference
    ? `${reference.source} · ${priceSourceTime(reference.observedAt, "reference")}`
    : "No benchmark rate available";

  return (
    <>
      <CostBreakdown
        amount={amount}
        from={from}
        to={to}
        recipient={row.recipientAmount}
        rate={row.rate}
        midRate={reference?.rate ?? null}
        complete={complete}
        unquotedFxSpread={isUnquotedFxSpread(row)}
        partialReference={isPartialRef}
        journey={overviewJourney}
        onViewFees={onViewFees}
      />
      {offer ? (
        <div className={styles.offerBox}>
          <span><Gift size={14} aria-hidden />Offer{offer.newCustomersOnly ? " · new customers" : ""}{offerEnds(offer) ? ` · ${offerEnds(offer)}` : ""}</span>
          <strong>{offer.headline}</strong>
          <p>{offer.terms} The price above doesn’t include it.</p>
          <a href={offer.sourceUrl} target="_blank" rel="noreferrer noopener">Offer terms on the provider’s site<ArrowUpRight size={12} aria-hidden /></a>
        </div>
      ) : null}
      <Link href={(guest ? "/tools/fx-widget?" : "/app/developers/widget?") + new URLSearchParams({
        layout: "calculator", from, to, amount: String(amount), profile: profile === "personal" || !profile ? "personal" : "business",
      })} prefetch={false} className={styles.widgetLink}>
        <span>
          <strong>Add this calculator to your app</strong>
          <span>Let your users compare transfer fees, exchange rates and payouts with a Railor widget.</span>
          <span className={styles.widgetAction}>Customize widget <ArrowRight size={16} aria-hidden /></span>
        </span>
        <span className={styles.widgetPreview} aria-hidden="true">
          {[from, to].map(currency => {
            const flag = currencyFlagCode(currency);
            return <span key={currency}>
              <i />
              {flag && <Flag code={flag} size={16} round />}
              {currency}
            </span>;
          })}
          <ArrowDownUp size={22} />
          <b><CodeXml size={25} /></b>
        </span>
      </Link>
      {isPremium ? (
        <PricingMethodologyCard
          sourceLabel={sourceLabel}
          sourceTime={sourceTime}
          checked={checked}
          expiresAt={row.expiresAt}
          midMarketSource={midMarketSourceText}
          primarySourceUrl={row.source.url}
          primarySourceNote={row.source.label}
          sources={methodologySources}
          webEvidence={webEvidence}
        />
      ) : null}
    </>
  );
}
