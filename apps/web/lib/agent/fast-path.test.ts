import { describe, expect, it } from "vitest";
import { buildFastRailorFindings, buildPricePreview, parseFastIntent } from "./fast-path";

describe("parseFastIntent", () => {
  it("extracts fiat freelancer receive corridor from natural phrasing", () => {
    const intent = parseFastIntent(
      "I'm a freelancer in India. Cheapest way for my US client to pay me $1,700 with e-FIRA?",
      null,
    );
    expect(intent).toMatchObject({
      kind: "fiat",
      amount: 1700,
      from: "USD",
      to: "INR",
      country: "IN",
      profile: "freelancer",
      direction: "receive",
      purpose: "services",
    });
  });

  it("extracts explicit currency pair and named providers", () => {
    const intent = parseFastIntent(
      "Compare Wise, Skydo, Payoneer, and Xflow for $5,000 USD to INR",
      null,
    );
    expect(intent).toMatchObject({
      kind: "fiat",
      amount: 5000,
      from: "USD",
      to: "INR",
      providers: ["wise", "skydo", "payoneer", "xflow"],
    });
  });

  it("extracts stablecoin off-ramp queries with network and destination", () => {
    const intent = parseFastIntent(
      "Best FEMA-compliant way to cash out $10,000 USDC on Polygon to INR?",
      null,
    );
    expect(intent).toMatchObject({
      kind: "stablecoin",
      asset: "USDC",
      amount: 10000,
      network: "polygon",
      destination: "INR",
    });
  });

  it("returns null for complex conceptual/regulatory questions so LLM planner handles them", () => {
    expect(parseFastIntent("How does India LRS TCS 20% work on foreign education remittances?", null)).toBeNull();
    expect(parseFastIntent("Explain SWIFT OUR vs SHA vs BEN charges", null)).toBeNull();
  });
});

describe("buildPricePreview & buildFastRailorFindings", () => {
  it("ranks only complete, eligible, non-alerted providers and formats exact fees", () => {
    const payload = {
      source_currency: "USD",
      destination_currency: "INR",
      amount: 1700,
      reference: { rate: 93.0425, mid_market_value: 158172.25, observed_at: "2026-12-04" },
      prices: [
        {
          provider: "partial-co",
          provider_name: "Partial Co",
          recipient_amount: 158100,
          fee_amount: 1,
          fee_currency: "USD",
          rate: 93.04,
          total_cost_pct: 0.05,
          cost_complete: false,
          delivery: "1 day",
        },
        {
          provider: "alerted-co",
          provider_name: "Alerted Co",
          recipient_amount: 158000,
          fee_amount: 2,
          fee_currency: "USD",
          rate: 93.04,
          total_cost_pct: 0.1,
          cost_complete: true,
          compliance: { status: "alert", label: "ED Alert", title: "FEMA inquiry" },
        },
        {
          provider: "dashx",
          provider_name: "DashX",
          recipient_amount: 157618.65,
          fee_amount: 5.95,
          fee_currency: "USD",
          rate: 93.0425,
          total_cost_pct: 0.35,
          cost_complete: true,
          tax_included: "No GST",
          receipt: "Free eFIRA",
          delivery: "Within 24h",
        },
        {
          provider: "infinity",
          provider_name: "Infinity",
          recipient_amount: 157381.39,
          fee_amount: 8.5,
          fee_currency: "USD",
          rate: 93.0425,
          total_cost_pct: 0.5,
          cost_complete: true,
          tax_included: "GST included",
          receipt: "Free FIRA",
          delivery: "1-2 business days",
        },
      ],
    };

    const preview = buildPricePreview({ result: JSON.stringify(payload) }, "E1");
    expect(preview).not.toBeNull();
    expect(preview!.headline).toContain("DashX lands the most: 157,618.65 INR for 1,700 USD");
    expect(preview!.options.map((o) => o.slug)).toEqual(["dashx", "infinity"]);
    expect(preview!.options[0]).toMatchObject({
      name: "DashX",
      slug: "dashx",
      receives: "157,618.65 INR",
      fee: "5.95 USD (0.35%)",
      fxRate: "0% FX margin (93.0425)",
      taxNote: "No GST · Free eFIRA",
      speed: "Within 24h",
      evidence: ["E1"],
      status: "verified",
    });

    const findings = buildFastRailorFindings({ result: JSON.stringify(payload) }, "E1");
    expect(findings.length).toBeGreaterThanOrEqual(3);
    expect(findings[0]!.statement).toContain("93.0425");
  });
});
