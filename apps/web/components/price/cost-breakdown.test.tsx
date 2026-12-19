import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { PriceRow } from "@railor/core";
import { buildOverviewJourney, isCryptoProvider } from "../../lib/overview-journey";
import { extractTransferLimits } from "../../lib/format-provider-facts";
import { providerFacts } from "../../lib/provider-facts";
import { costPosition, CostBreakdown } from "./cost-breakdown";
import { TransferLimits } from "./provider-summary";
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
  it("shows the route and compact cost gauge without repeating the payout or transfer limits", () => {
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
        journey={journey}
      />,
    );
    const plain = text(html);

    expect(plain).toContain("Payout destination");
    expect(plain).toContain("Lands in your INR bank");
    expect(plain).not.toContain("Estimated payout");
    expect(plain).not.toContain("92,662.74");
    expect(plain).not.toContain("Transfer limits");
    expect(plain).toContain("Effective rate after fees");
    expect(plain).toContain("$1 = ₹92.6627");
    expect(plain).not.toContain("92.9882");

    // One accessible gauge next to the payout steps
    expect(html).toContain('role="img" aria-label="Low cost, 0.35%"');
    expect(plain).not.toContain("bps");
    expect(plain).toContain("0.35%");
    expect(plain).toContain("Low cost");
    expect(plain).not.toContain("mid-market");
    expect(html).toContain("/images/provider-details/bank.webp");

    // 3-step send/receive guide
    expect(plain).toContain("How you get paid");
    expect(plain).toContain("Share your USD account details");
    expect(plain).toContain("DashX converts USD to INR");
    expect(plain).toContain("Receive INR in your bank");

    // No redundant fee breakdown or transfer requirements in Overview
    expect(plain).not.toContain("Where the cost comes from");
    expect(plain).not.toContain("Exchange-rate margin");
    expect(plain).not.toContain("Transfer requirements");
  });

  it.each(["Free eFIRA for fiat receipts", "Free e-FIRA advertised", "Free FIRA"])("leaves %s in the provider header only", label => {
    const row = makeRow({
      receipt: label,
      profileAssessment: { payment: { receipt: { label } } } as PriceRow["profileAssessment"],
    });
    const route = { from: "USD", to: "INR", receiving: true };
    expect(buildOverviewJourney({ ...route, row }).proof).toBeNull();
    expect(buildOverviewJourney({ ...route, row: makeRow({ receipt: label }) }).proof).toBe(label);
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

  it("uses natural in-app funding copy for Transfer app providers like Taptap Send", () => {
    const row = makeRow({
      providerSlug: "taptap-send",
      providerName: "Taptap Send",
      side: "payer",
      paymentMethods: ["transfer_service"],
    });
    const journey = buildOverviewJourney({ row, from: "USD", to: "EUR", fundingMethod: "Transfer app", receiving: false });
    expect(journey.kind).toBe("bank");
    expect(journey.steps[0].title).toBe("Pay USD in Taptap Send");
    expect(journey.steps[0].detail).toContain("in the Taptap Send app");
    expect(journey.steps[0].detail).not.toContain("with Transfer app");
  });

  it("renders structured policy limits for DashX and clean fallback when no limits are published", () => {
    const dashxFacts = providerFacts("dashx", { from: "USD", to: "INR" });
    const dashxLimits = extractTransferLimits(dashxFacts?.limits?.lines ?? [], { from: "USD", to: "INR", amount: 1000 });
    const dashxHtml = renderToStaticMarkup(<TransferLimits limits={dashxLimits} fallbackProvider="DashX" />);
    const dashxPlain = text(dashxHtml);
    expect(dashxPlain).toContain("No fixed cap");
    expect(dashxPlain).toContain("RBI/FEMA & AD-I bank rules");
    expect(dashxPlain).toContain("Within limit");
    expect(dashxPlain).toContain("No published min");
    expect(dashxPlain).not.toContain("Not published");
    expect(dashxPlain).not.toContain("Check provider");

    const zendtHtml = renderToStaticMarkup(<TransferLimits limits={null} fallbackProvider="Zendt" />);
    const zendtPlain = text(zendtHtml);
    expect(zendtPlain).toContain("Account-specific limits");
    expect(zendtPlain).toContain("Confirmed inside Zendt");
    expect(zendtPlain).not.toContain("Not published");
    expect(zendtPlain).not.toContain("Check provider");
  });

  it("omits the gauge when the price cannot be calculated", () => {
    const journey = buildOverviewJourney({ row: makeRow(), from: "USD", to: "INR", receiving: true });
    const props = { amount: 1000, from: "USD", to: "INR", rate: 92, recipient: 91000, midRate: 92, complete: false, journey };
    for (const missing of [{ midRate: null }, { recipient: null }, { unquotedFxSpread: true }]) {
      const html = renderToStaticMarkup(<CostBreakdown {...props} {...missing}/>);
      expect(html).not.toContain('role="img"');
      expect(text(html)).toContain("How you get paid");
    }
  });

  it("keeps fee details accessible and labels incomplete gateway costs as a minimum", () => {
    const journey = buildOverviewJourney({ row: makeRow(), from: "USD", to: "INR", receiving: true });
    const html = renderToStaticMarkup(<CostBreakdown amount={100} from="USD" to="USD" rate={0.98}
      recipient={98} midRate={1} complete={false} gateway journey={journey} onViewFees={() => {}}/>);
    expect(html).toContain('aria-label="Moderate cost, at least 2.00%"');
    expect(text(html)).toContain("View fees");
    expect(text(html)).not.toContain("exchange margin is excluded");
  });

  it("clamps the indicator to its scale and formats negative and large costs", () => {
    expect([-25, 0, 35, 250, 500, 1250].map(costPosition)).toEqual([0, 0, 7, 50, 100, 100]);

    const journey = buildOverviewJourney({ row: makeRow(), from: "JPY", to: "AED", receiving: false });
    const promoHtml = renderToStaticMarkup(
      <CostBreakdown
        amount={1000}
        from="JPY"
        to="AED"
        recipient={22.89}
        rate={0.02289}
        midRate={0.02286}
        complete={false}
        journey={journey}
      />,
    );
    const promoPlain = text(promoHtml);
    expect(promoPlain).toContain("0.13%");
    expect(promoPlain).toContain("Extra payout");

    const highHtml = renderToStaticMarkup(
      <CostBreakdown
        amount={1000}
        from="JPY"
        to="AED"
        recipient={20.0}
        rate={0.02}
        midRate={0.02286}
        complete
        journey={journey}
      />,
    );
    const highPlain = text(highHtml);
    expect(highHtml).toContain("rotate(175.5 90 91)");
    expect(highPlain).toContain("12.51%");
    expect(highHtml).toContain("High cost");

    // Low-unit rates like JPY -> GBP (0.004753 vs 0.004791) keep 6 decimals instead of collapsing both to 0.0048.
    const smallRateHtml = renderToStaticMarkup(
      <CostBreakdown
        amount={1000}
        from="JPY"
        to="GBP"
        recipient={4.75}
        rate={0.00475333}
        midRate={0.004791}
        complete={false}
        journey={buildOverviewJourney({ row: makeRow({ providerSlug: "airwallex", providerName: "Airwallex" }), from: "JPY", to: "GBP", receiving: false })}
      />,
    );
    const smallRatePlain = text(smallRateHtml);
    expect(smallRatePlain).toContain("0.004753");
    expect(smallRatePlain).not.toContain("0.004791");
  });
});

describe("extractTransferLimits across key real provider schedules", () => {
  it("parses DashX, Taptap Send, Instarem, Skydo, Currencies Direct, Mulya, Sendwave, and Wise accurately", () => {
    const dashx = extractTransferLimits(providerFacts("dashx", { from: "USD", to: "INR" })?.limits?.lines ?? [], { from: "USD", to: "INR", amount: 1000 });
    expect(dashx.min).toBeNull();
    expect(dashx.max).toMatchObject({ amount: "none", formatted: "No fixed cap", qualifier: "RBI/FEMA & AD-I bank rules" });
    expect(dashx.status).toBe("within");

    const taptap = extractTransferLimits(providerFacts("taptap-send", { from: "USD", to: "EUR" })?.limits?.lines ?? [], { from: "USD", to: "EUR", amount: 1000 });
    expect(taptap.max).toMatchObject({ amount: 10000, currency: "USD", formatted: "$10,000", qualifier: "/ transfer" });
    expect(taptap.status).toBe("within");

    const instarem = extractTransferLimits(providerFacts("instarem", { from: "USD", to: "INR" })?.limits?.lines ?? [], { from: "USD", to: "INR", amount: 1000 });
    expect(instarem.min).toMatchObject({ amount: 1, currency: "USD", formatted: "$1" });
    expect(instarem.max).toMatchObject({ amount: 12000, currency: "USD", formatted: "$12,000", qualifier: "/ month" });
    expect(instarem.status).toBe("within");

    const skydo = extractTransferLimits(providerFacts("skydo", { from: "USD", to: "INR" })?.limits?.lines ?? [], { from: "USD", to: "INR", amount: 1000 });
    expect(skydo.min).toMatchObject({ amount: 50, currency: "USD", formatted: "$50" });
    expect(skydo.max).toMatchObject({ amount: 2500000, currency: "INR", formatted: "₹2,500,000", qualifier: "/ transfer" });
    expect(skydo.status).toBe("within");

    const cdGbp = extractTransferLimits(providerFacts("currencies-direct", { from: "GBP", to: "EUR" })?.limits?.lines ?? [], { from: "GBP", to: "EUR", amount: 1000 });
    expect(cdGbp.min).toMatchObject({ amount: 10, currency: "GBP", formatted: "£10" });
    expect(cdGbp.max).toMatchObject({ amount: 500000, currency: "GBP", formatted: "£500,000", qualifier: "/ transfer" });

    const cdUsd = extractTransferLimits(providerFacts("currencies-direct", { from: "USD", to: "EUR" })?.limits?.lines ?? [], { from: "USD", to: "EUR", amount: 1000 });
    expect(cdUsd.min).toMatchObject({ amount: 10, currency: "GBP", formatted: "£10" });
    expect(cdUsd.max).toMatchObject({ amount: "none", formatted: "No upper limit", qualifier: "Larger transfers by phone" });

    const mulya = extractTransferLimits(providerFacts("mulya", { from: "USD", to: "INR" })?.limits?.lines ?? [], { from: "USD", to: "INR", amount: 1000 });
    expect(mulya.min).toMatchObject({ amount: "none", formatted: "No minimum" });
    expect(mulya.max).toMatchObject({ amount: 1000000, currency: "USD", formatted: "$1,000,000", qualifier: "/ transfer" });

    const sendwaveUsd = extractTransferLimits(providerFacts("sendwave", { from: "USD", to: "INR" })?.limits?.lines ?? [], { from: "USD", to: "INR", amount: 1000 });
    expect(sendwaveUsd.max).toMatchObject({ amount: "dynamic", formatted: "Tiered by KYC" });

    const sendwaveCad = extractTransferLimits(providerFacts("sendwave", { from: "CAD", to: "INR" })?.limits?.lines ?? [], { from: "CAD", to: "INR", amount: 1000 });
    expect(sendwaveCad.max).toMatchObject({ amount: 12000, currency: "CAD", formatted: "C$12,000", qualifier: "/ month" });

    const wise = extractTransferLimits(providerFacts("wise", { from: "USD", to: "INR" })?.limits?.lines ?? [], { from: "USD", to: "INR", amount: 1000 });
    expect(wise.min).toBeNull();
    expect(wise.max).toMatchObject({ amount: 20000000, currency: "USD", formatted: "$20,000,000" });
    expect(wise.status).toBe("within");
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

describe("partial & unquoted-FX safeguards and SWIFT journey copy", () => {
  it("hides 0 bps green gauge when FX spread is unquoted (Standard Chartered / IDFC FIRST style)", () => {
    const html = renderToStaticMarkup(
      <CostBreakdown
        amount={1000}
        from="INR"
        to="ZMW"
        recipient={228.52}
        rate={0.228518}
        midRate={0.228518}
        complete={false}
        unquotedFxSpread
        partialReference
        journey={buildOverviewJourney({
          row: makeRow({ providerSlug: "standard-chartered", providerName: "Standard Chartered", side: "payer", paymentMethods: ["local_bank", "wire"] }),
          from: "INR",
          to: "ZMW",
          fundingMethod: "Bank transfer / International wire",
        })}
      />,
    );
    const plain = text(html);
    expect(plain).toContain("FX spread quoted by provider");
    expect(plain).toContain("FX unquoted");
    expect(plain).not.toContain("Effective rate after fees");
    expect(plain).toContain("does not publish its live FX spread");
    expect(plain).not.toContain("0 bps");
    expect(plain).not.toContain("Small gap");
  });

  it("labels partial published fee gaps accurately and uses SWIFT rail copy for wire routes", () => {
    const row = makeRow({
      providerSlug: "extravelmoney",
      providerName: "ExTravelMoney",
      side: "payer",
      partial: true,
      feeAmount: 590,
      feeCurrency: "INR",
      paymentMethods: ["local_bank", "wire"],
    });
    const journey = buildOverviewJourney({
      row,
      from: "INR",
      to: "ZMW",
      fundingMethod: "Bank transfer / International wire",
      receiving: false,
    });
    expect(journey.steps[1].detail).toContain("SWIFT / partner bank rails");
    expect(journey.steps[1].detail).not.toContain("local payout rail");

    const html = renderToStaticMarkup(
      <CostBreakdown
        amount={1000}
        from="INR"
        to="ZMW"
        recipient={93.69}
        rate={0.228518}
        midRate={0.228518}
        complete={false}
        partialReference
        journey={journey}
      />,
    );
    const plain = text(html);
    expect(plain).not.toContain("mid-market");
    expect(plain).toContain("59.00%");
    expect(plain).not.toContain("Effective rate after fees");
    expect(plain).toContain("reflects only the stated upfront fee");
  });

  it("renders unquoted-FX card when partialReference is at mid-market even if unquotedFxSpread flag is false, and avoids false better/small-gap labels", () => {
    const htmlAtMid = renderToStaticMarkup(
      <CostBreakdown
        amount={1000}
        from="USD"
        to="EUR"
        recipient={920.0}
        rate={0.92}
        midRate={0.92}
        complete={false}
        partialReference
        journey={buildOverviewJourney({ row: makeRow({ providerSlug: "hdfc-bank", providerName: "HDFC Bank", side: "payer" }), from: "USD", to: "EUR", receiving: false })}
      />,
    );
    const plainAtMid = text(htmlAtMid);
    expect(plainAtMid).toContain("FX spread quoted by provider");
    expect(plainAtMid).toContain("FX unquoted");

    // Tiny sub-cent rounding noise (-0.002 EUR -> bps === 0) must not show "Extra payout".
    const htmlTinyNoise = renderToStaticMarkup(
      <CostBreakdown
        amount={1000}
        from="USD"
        to="EUR"
        recipient={920.002}
        rate={0.920002}
        midRate={0.92}
        complete={false}
        journey={buildOverviewJourney({ row: makeRow({ providerSlug: "wise", providerName: "Wise", side: "payer" }), from: "USD", to: "EUR", receiving: false })}
      />,
    );
    expect(text(htmlTinyNoise)).not.toContain("Extra payout");

    // Partial published low-fee schedule clarifies "Stated fee only" instead of "Small gap".
    const htmlStatedOnly = renderToStaticMarkup(
      <CostBreakdown
        amount={1000}
        from="USD"
        to="EUR"
        recipient={915.0}
        rate={0.92}
        midRate={0.92}
        complete={false}
        partialReference
        journey={buildOverviewJourney({ row: makeRow({ providerSlug: "extravelmoney", providerName: "ExTravelMoney", side: "payer" }), from: "USD", to: "EUR", receiving: false })}
      />,
    );
    const plainStatedOnly = text(htmlStatedOnly);
    expect(plainStatedOnly).toContain("Stated fee only");
    expect(plainStatedOnly).not.toContain("Small gap");
  });
});
