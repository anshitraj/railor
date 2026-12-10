import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { PriceRow } from "@railor/core";
import { buildOverviewJourney, isCryptoProvider } from "../../lib/overview-journey";
import { extractTransferLimits } from "../../lib/format-provider-facts";
import { providerFacts } from "../../lib/provider-facts";
import { bpsToNeedleAngle, CostBreakdown, GAUGE_SEGMENTS } from "./cost-breakdown";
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
    const dashxHtml = renderToStaticMarkup(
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
        limitsSummary={dashxLimits}
        journey={buildOverviewJourney({ row: makeRow(), from: "USD", to: "INR", receiving: true })}
      />,
    );
    const dashxPlain = text(dashxHtml);
    expect(dashxPlain).toContain("No fixed cap");
    expect(dashxPlain).toContain("RBI/FEMA & AD-I bank rules");
    expect(dashxPlain).toContain("Within limit");
    expect(dashxPlain).toContain("No published min");
    expect(dashxPlain).not.toContain("Not published");
    expect(dashxPlain).not.toContain("Check provider");

    const zendtHtml = renderToStaticMarkup(
      <CostBreakdown
        amount={1000}
        from="USD"
        to="INR"
        recipient={92439.57}
        rate={92.9882}
        midRate={92.9882}
        complete
        receiveLabel="Estimated payout"
        providerSlug="zendt"
        providerName="Zendt"
        limitsSummary={null}
        journey={buildOverviewJourney({ row: makeRow({ providerSlug: "zendt", providerName: "Zendt" }), from: "USD", to: "INR", receiving: true })}
      />,
    );
    const zendtPlain = text(zendtHtml);
    expect(zendtPlain).toContain("Account-specific limits");
    expect(zendtPlain).toContain("Confirmed inside Zendt");
    expect(zendtPlain).not.toContain("Not published");
    expect(zendtPlain).not.toContain("Check provider");
  });

  it("maps every BPS band cleanly onto its matching colored gauge segment and formats negative & large bps without overflow", () => {
    const samples: Array<[number, number]> = [
      [-25, 0],
      [0, 0],
      [35, 0],
      [75, 1],
      [162, 2],
      [250, 3],
      [420, 4],
      [1250, 4],
    ];
    for (const [bps, expectedSegIdx] of samples) {
      const rotate = bpsToNeedleAngle(bps);
      const polarDeg = rotate - 90;
      const seg = GAUGE_SEGMENTS[expectedSegIdx]!;
      expect(polarDeg).toBeGreaterThanOrEqual(seg.start - 0.01);
      expect(polarDeg).toBeLessThanOrEqual(seg.end + 0.01);
    }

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
        receiveLabel="Reference amount"
        providerSlug="remitly"
        providerName="Remitly"
        journey={journey}
      />,
    );
    const promoPlain = text(promoHtml);
    expect(promoPlain).toContain("−13 bps");
    expect(promoPlain).toContain("0.13% better");
    expect(promoPlain).toContain("Better than mid-market");

    const highHtml = renderToStaticMarkup(
      <CostBreakdown
        amount={1000}
        from="JPY"
        to="AED"
        recipient={20.0}
        rate={0.02}
        midRate={0.02286}
        complete
        receiveLabel="Estimated payout"
        providerSlug="bank"
        providerName="Bank"
        journey={journey}
      />,
    );
    const highPlain = text(highHtml);
    expect(highPlain).toContain("1,251 bps");
    expect(highPlain).toContain("12.51% total cost");
    expect(highHtml).toContain('data-size="sm"');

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
        receiveLabel="Reference amount"
        providerSlug="airwallex"
        providerName="Airwallex"
        journey={buildOverviewJourney({ row: makeRow({ providerSlug: "airwallex", providerName: "Airwallex" }), from: "JPY", to: "GBP", receiving: false })}
      />,
    );
    const smallRatePlain = text(smallRateHtml);
    expect(smallRatePlain).toContain("0.004753");
    expect(smallRatePlain).toContain("0.004791");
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
        receiveLabel="Reference amount"
        providerSlug="standard-chartered"
        providerName="Standard Chartered"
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
        receiveLabel="Reference amount"
        providerSlug="extravelmoney"
        providerName="ExTravelMoney"
        journey={journey}
      />,
    );
    const plain = text(html);
    expect(plain).toContain("Stated fee gap vs mid-market");
    expect(plain).toContain("59.00% stated fee gap");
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
        receiveLabel="Reference amount"
        providerSlug="hdfc-bank"
        providerName="HDFC Bank"
        journey={buildOverviewJourney({ row: makeRow({ providerSlug: "hdfc-bank", providerName: "HDFC Bank", side: "payer" }), from: "USD", to: "EUR", receiving: false })}
      />,
    );
    const plainAtMid = text(htmlAtMid);
    expect(plainAtMid).toContain("FX spread quoted by provider");
    expect(plainAtMid).toContain("FX unquoted");

    // Tiny sub-cent rounding noise (-0.002 EUR -> bps === 0) must not show "Better than mid-market".
    const htmlTinyNoise = renderToStaticMarkup(
      <CostBreakdown
        amount={1000}
        from="USD"
        to="EUR"
        recipient={920.002}
        rate={0.920002}
        midRate={0.92}
        complete={false}
        receiveLabel="Estimated payout"
        providerSlug="wise"
        providerName="Wise"
        journey={buildOverviewJourney({ row: makeRow({ providerSlug: "wise", providerName: "Wise", side: "payer" }), from: "USD", to: "EUR", receiving: false })}
      />,
    );
    expect(text(htmlTinyNoise)).not.toContain("Better than mid-market");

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
        receiveLabel="Reference amount"
        providerSlug="extravelmoney"
        providerName="ExTravelMoney"
        journey={buildOverviewJourney({ row: makeRow({ providerSlug: "extravelmoney", providerName: "ExTravelMoney", side: "payer" }), from: "USD", to: "EUR", receiving: false })}
      />,
    );
    const plainStatedOnly = text(htmlStatedOnly);
    expect(plainStatedOnly).toContain("Stated fee only");
    expect(plainStatedOnly).not.toContain("Small gap");
  });
});
