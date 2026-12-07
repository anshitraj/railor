import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@railor/database", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@railor/database")>();
  return {
    ...actual,
    getDb: async () => {
      throw new Error("no-db-in-unit-test");
    },
  };
});

import {
  buildProviderProfile,
  calculateIndiaRemittanceTaxes,
  computeFxAnalytics,
  queryRegulatoryAlerts,
  searchRailorGuides,
} from "./knowledge";

describe("Metabolic internal Railor knowledge engine", () => {
  it("retrieves FY 2026-27 India LRS/TCS, NRE/NRO, and SWIFT OUR/SHA/BEN guides accurately", () => {
    const lrs = searchRailorGuides("India LRS TCS 2026 education loan 10 lakh");
    expect(lrs[0]?.slug).toBe("lrs-limit-and-tcs-explained");
    const lrsText = JSON.stringify(lrs[0]);
    expect(lrsText).toContain("250,000");
    expect(lrsText).toContain("2%");
    expect(lrsText).toContain("80E");

    const nri = searchRailorGuides("NRE NRO Form 15CB repatriation 1 million");
    expect(nri[0]?.slug).toBe("send-money-to-india-nre-nro-accounts");
    expect(JSON.stringify(nri[0])).toContain("15CB");

    const swift = searchRailorGuides("SWIFT OUR SHA BEN correspondent bank fee");
    expect(swift[0]?.slug).toBe("swift-charges-our-sha-ben-explained");
  });

  it("builds a unified first-party dossier for Wise India KYC + limits and surfaces ED FEMA alerts for Dodo Payments", async () => {
    const wise = await buildProviderProfile("wise", { from: "USD", to: "INR", profile: "personal", country: "IN", direction: "send" });
    expect(wise).not.toBeNull();
    expect(wise?.kyc?.documents.join(" ")).toContain("Indian passport");
    expect(wise?.kyc?.documents.join(" ")).toContain("cannot accept Aadhaar");
    expect(wise?.published_facts?.limits?.join(" ")).toContain("200,000 INR via UPI");

    const dodo = await buildProviderProfile("dodo-payments", { from: "USD", to: "INR", profile: "freelancer", country: "IN", direction: "receive" });
    expect(dodo?.compliance_status?.status).toBe("alert");
    expect(dodo?.active_regulatory_alerts.length).toBeGreaterThanOrEqual(1);
    expect(dodo?.active_regulatory_alerts[0]?.detail).toContain("Enforcement Directorate");

    const alerts = await queryRegulatoryAlerts({ country: "IN", alertsOnly: true });
    expect(alerts.rules.map((r) => r.provider)).toContain("dodo-payments");
    expect(alerts.rules.map((r) => r.provider)).toContain("aspora");
  });

  it("computes deterministic Aladdin-style FX analytics (high, low, percentile, volatility)", () => {
    const stats = computeFxAnalytics({
      from: "USD",
      to: "INR",
      start: "2026-11-01",
      end: "2026-11-05",
      source: "Frankfurter",
      sourceUrl: "https://frankfurter.dev/",
      note: "ref",
      points: [
        { date: "2026-11-01", rate: 90.0 },
        { date: "2026-11-02", rate: 91.0 },
        { date: "2026-11-03", rate: null },
        { date: "2026-11-04", rate: 92.0 },
        { date: "2026-11-05", rate: 94.0 },
      ],
    });
    expect(stats).not.toBeNull();
    expect(stats?.period_low).toEqual({ rate: 90, date: "2026-11-01" });
    expect(stats?.period_high).toEqual({ rate: 94, date: "2026-11-05" });
    expect(stats?.percentile_in_range).toBe(100);
    expect(stats?.timing_signal).toContain("Near the top");
    expect(stats?.annualized_volatility_pct).toBeGreaterThan(0);

    // Preserves 6-decimal precision on weak-unit source currencies like JPY -> GBP (never rounded to 0.0048)
    const jpyStats = computeFxAnalytics({
      from: "JPY",
      to: "GBP",
      start: "2026-12-01",
      end: "2026-12-03",
      source: "Frankfurter",
      sourceUrl: "https://frankfurter.dev/",
      note: "ref",
      points: [
        { date: "2026-12-01", rate: 0.00475333 },
        { date: "2026-12-02", rate: 0.00479112 },
        { date: "2026-12-03", rate: 0.00480139 },
      ],
    });
    expect(jpyStats?.period_low.rate).toBe(0.004753);
    expect(jpyStats?.latest_rate).toBe(0.004801);
  });

  it("computes exact FY 2026-27 India LRS TCS, multi-PAN split, and CGST Rule 32(2)(b) forex GST", () => {
    const edu18L = calculateIndiaRemittanceTaxes({
      amountInr: 1_800_000,
      purpose: "education_self_funded",
      numPans: 2,
    });
    expect(edu18L.single_pan_tcs.tcs_amount_inr).toBe(16_000);
    expect(edu18L.split_across_pans?.amount_per_pan_inr).toBe(900_000);
    expect(edu18L.split_across_pans?.total_tcs_inr).toBe(0);
    expect(edu18L.split_across_pans?.tcs_cashflow_saved_inr).toBe(16_000);

    const wire8L = calculateIndiaRemittanceTaxes({
      amountInr: 800_000,
      purpose: "gift_or_other_lrs",
      bankFeeInr: 1_000,
    });
    expect(wire8L.single_pan_tcs.tcs_amount_inr).toBe(0);
    expect(wire8L.forex_conversion_gst.gst_amount_inr).toBe(810);
    expect(wire8L.bank_fee_with_gst?.total_fee_incl_gst_inr).toBe(1_180);

    // Asymmetric multi-PAN split with prior ₹7L LRS used on primary PAN + ₹15L UK gift
    const giftSplit = calculateIndiaRemittanceTaxes({
      amountInr: 1_500_000,
      purpose: "gift_or_other_lrs",
      priorLrsUsedInr: 700_000,
      panAllocations: [
        { label: "Primary", amountInr: 500_000, priorLrsUsedInr: 700_000 },
        { label: "Spouse", amountInr: 1_000_000, priorLrsUsedInr: 0 },
      ],
    });
    expect(giftSplit.single_pan_tcs.cumulative_lrs_inr).toBe(2_200_000);
    expect(giftSplit.single_pan_tcs.tcs_amount_inr).toBe(240_000);
    expect(giftSplit.forex_conversion_gst.gst_amount_inr).toBe(1_080);
    expect(giftSplit.split_across_pans?.total_tcs_inr).toBe(40_000);
    expect(giftSplit.split_across_pans?.tcs_cashflow_saved_inr).toBe(200_000);
    expect(giftSplit.split_across_pans?.total_forex_gst_across_splits_inr).toBe(1_530);
    expect(giftSplit.split_across_pans?.extra_forex_gst_vs_single_inr).toBe(450);

    // Automatic optimal multi-PAN split when numPans=2 and priorLrsUsedInr > 0
    const autoOptimal = calculateIndiaRemittanceTaxes({
      amountInr: 1_500_000,
      purpose: "gift_or_other_lrs",
      priorLrsUsedInr: 700_000,
      numPans: 2,
    });
    expect(autoOptimal.split_across_pans?.total_tcs_inr).toBe(40_000);
    expect(autoOptimal.split_across_pans?.tcs_cashflow_saved_inr).toBe(200_000);
  });
});
