import { describe, expect, it } from "vitest";
import type { PriceRow } from "@railor/core";
import {
  PRESET_COMPARISONS,
  computeRateMarkupPct,
  condenseComparisonFact,
  paymentMethodLabel,
  pickTopComparisonRows,
} from "./compare-presets";

function mockRow(over: Partial<PriceRow>): PriceRow {
  return {
    providerSlug: "wise",
    providerName: "Wise",
    basis: "live_public",
    recipientAmount: 405.55,
    feeAmount: 954.74,
    feeCurrency: "INR",
    rate: 0.0082689,
    totalCostPct: 0.02,
    partial: false,
    costComplete: true,
    delivery: "Same day",
    observedAt: "2026-12-04T06:37:00.000Z",
    source: { label: "Wise public quote" },
    notes: [],
    ...over,
  };
}

describe("compare presets & helpers", () => {
  it("provides 39 unique curated pre-built global corridor comparisons", () => {
    expect(PRESET_COMPARISONS.length).toBeGreaterThanOrEqual(35);
    expect(PRESET_COMPARISONS.length).toBeLessThanOrEqual(50);
    expect(PRESET_COMPARISONS).toHaveLength(39);
    const ids = new Set(PRESET_COMPARISONS.map((c) => `${c.from}:${c.to}`));
    expect(ids.size).toBe(PRESET_COMPARISONS.length);
  });

  it("condenses verbose KYC, timing, fee, and limit facts into scannable values", () => {
    expect(
      condenseComparisonFact(
        "KYC / KYB requirements",
        "Business registration certificate, TIN/VAT tax registration, government IDs for directors and UBOs, and board resolution.",
      ),
    ).toBe("CoI · Tax / VAT ID · Photo ID +1");

    expect(condenseComparisonFact("Onboarding time", "3–14 business days (KYB)")).toBe("3–14 days");
    expect(condenseComparisonFact("Payout timing", "Same day to 1 working day")).toBe("Same day – 1 day");
    expect(
      condenseComparisonFact("Published fees", "Free signup and 0 monthly fee; channel-specific local mobile-money, ACH and RTGS payout fees."),
    ).toBe("ACH and RTGS payout fees");
    expect(condenseComparisonFact("Published limits", "Minimum fiat bank withdrawal is 3,000 USD.")).toBe("Min $3,000");
  });

  it("computes exact FX markup percentage against mid-market", () => {
    expect(computeRateMarkupPct(0.0082689, 0.0082703)).toBe(0.02);
    expect(computeRateMarkupPct(0.0082, 0.0082703)).toBe(0.85);
    expect(computeRateMarkupPct(0.0083, 0.0082703)).toBe(0);
    expect(computeRateMarkupPct(null, 0.0082703)).toBeNull();
  });

  it("picks top distinct providers while ranking complete quotes ahead of partial references", () => {
    const partialHigher = mockRow({ providerSlug: "xoom", providerName: "Xoom", recipientAmount: 420, partial: true, costComplete: false });
    const wise = mockRow({ providerSlug: "wise", providerName: "Wise", recipientAmount: 405.55, partial: false });
    const instarem = mockRow({ providerSlug: "instarem", providerName: "Instarem", recipientAmount: 396.88, partial: false });

    const top = pickTopComparisonRows([partialHigher, instarem, wise], 2);
    expect(top.map((r) => r.providerSlug)).toEqual(["wise", "instarem"]);
  });

  it("formats readable payment method labels", () => {
    expect(paymentMethodLabel({ paymentMethods: ["local_bank"] })).toBe("Bank transfer");
    expect(paymentMethodLabel({ fundingLabel: "US bank account", paymentMethods: ["local_bank"] })).toBe("US bank account");
    expect(paymentMethodLabel({})).toBe("Bank transfer");
  });
});
