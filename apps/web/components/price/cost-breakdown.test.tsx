import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { PriceRow } from "@railor/core";
import { buildOverviewJourney, isCryptoProvider } from "../../lib/overview-journey";
import { CostBreakdown } from "./cost-breakdown";
import { PricingMethodologyCard } from "./pricing-methodology-card";

const text = (markup: string) =>
  markup.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

const makeRow = (over: Partial<PriceRow> = {}): PriceRow =>
  ({
    providerSlug: "dashx",
    providerName: "DashX",
    basis: "published",
    side: "recipient",
    recipientAmount: 92662.74,
    rate: 92.9882,
    feeAmount: 3.5,
    feeCurrency: "USD",
    notes: [],
    missing: [],
    source: { label: "DashX pricing page", url: "https://dashx.xyz/pricing" },
    observedAt: "2026-12-04T00:00:00Z",
    ...over,
  }) as unknown as PriceRow;

describe("revamped Overview tab (CostBreakdown + buildOverviewJourney)", () => {
  it("renders animated send→receive hero, speedometer bps gauge, min/max limits, and 3-step guide without fees breakdown", () => {
    const row = makeRow();
    const journey = buildOverviewJourney({ row, from: "USD", to: "INR", receiving: true });

    const html = renderToStaticMarkup(
      <CostBreakdown
        amount={1000}
        from="USD"
        to="INR"
        recipient={92662.74}
        rate={92.9882}
        midRate={92.9882}
        complete
        receiveLabel="Estimated payout"
        providerSlug="dashx"
        providerName="DashX"
        limitsSummary={{
          min: { amount: 10, currency: "USD", formatted: "$10" },
          max: { amount: 500000, currency: "USD", formatted: "$500,000", qualifier: "per transfer" },
          chips: [],
          status: "within",
          bullets: [],
        }}
        journey={journey}
      />,
    );
    const plain = text(html);

    // Hero send -> receive
    expect(plain).toContain("You send");
    expect(plain).toContain("1,000.00");
    expect(plain).toContain("Estimated payout");
    expect(plain).toContain("92,662.74");

    // Speedometer / Compass BPS gauge
    expect(html).toContain("<svg");
    expect(plain).toContain("35 bps");
    expect(plain).toContain("0.35%");
    expect(plain).toContain("Low cost");
    expect(plain).toContain("0 bps · Low");
    expect(plain).toContain("500+ · High");

    // Min & Max transfer limits
    expect(plain).toContain("Transfer limits");
    expect(plain).toContain("Minimum transfer");
    expect(plain).toContain("$10");
    expect(plain).toContain("Maximum transfer");
    expect(plain).toContain("$500,000");
    expect(plain).toContain("Within limit");

    // 3-step send/receive guide with provider logo
    expect(plain).toContain("How you get paid with DashX");
    expect(plain).toContain("Share local USD details");
    expect(plain).toContain("DashX collects");
    expect(plain).toContain("Receive INR in your bank");

    // No redundant fee breakdown or transfer requirements in Overview
    expect(plain).not.toContain("Where the cost comes from");
    expect(plain).not.toContain("Exchange-rate margin");
    expect(plain).not.toContain("Transfer requirements");
  });

  it("detects crypto/wallet providers and surfaces crypto wallet requirement in the 3-step flow", () => {
    const row = makeRow({
      providerSlug: "sling-money",
      providerName: "Sling Money",
      side: "payer",
      notes: ["Settled over USDC stablecoin rails"],
    });
    expect(isCryptoProvider(row)).toBe(true);

    const journey = buildOverviewJourney({ row, from: "EUR", to: "KES", fundingMethod: "Bank transfer" });
    expect(journey.kind).toBe("crypto");
    expect(journey.requirementLabel).toContain("Crypto wallet");
    expect(journey.steps).toHaveLength(3);
    expect(journey.steps[0].title).toContain("crypto wallet");
  });

  it("adapts 3-step guide for direct bank transfer providers where recipient needs no provider account", () => {
    const row = makeRow({
      providerSlug: "remitly",
      providerName: "Remitly",
      side: "payer",
    });
    const journey = buildOverviewJourney({ row, from: "USD", to: "INR", fundingMethod: "Bank transfer", receiving: false });
    expect(journey.kind).toBe("bank");
    expect(journey.requirementLabel).toContain("No Remitly account needed");
    expect(journey.steps).toHaveLength(3);
    expect(journey.steps[2].title).toContain("INR bank");
  });
});

describe("revamped premium PricingMethodologyCard", () => {
  it("renders structured audit tiles and deduplicated verified source cards", () => {
    const html = renderToStaticMarkup(
      <PricingMethodologyCard
        sourceLabel="Published estimate"
        sourceTime="Schedule reviewed 04 Dec 2026, 00:00 UTC"
        checked="just now"
        midMarketSource="Wise’s public rate · Collected 06 Dec 2026, 08:38 UTC"
        primarySourceUrl="https://dashx.xyz/pricing"
        sources={[
          { label: "DashX pricing page", url: "https://dashx.xyz/pricing" },
          { label: "DashX pricing page (dup)", url: "https://dashx.xyz/pricing" },
          { label: "Delivery timing", url: "https://dashx.xyz/delivery" },
        ]}
      />,
    );
    const plain = text(html);

    expect(plain).toContain("Pricing methodology & source");
    expect(plain).toContain("Premium");
    expect(plain).toContain("Published estimate");
    expect(plain).toContain("Verified first-party sources");
    expect(plain).toContain("2 sources");
    expect(plain).toContain("DashX pricing page");
    expect(plain).toContain("dashx.xyz");
    expect(plain).toContain("Delivery timing");
  });
});
