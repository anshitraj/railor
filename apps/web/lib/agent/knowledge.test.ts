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

import { buildProviderProfile, computeFxAnalytics, queryRegulatoryAlerts, searchRailorGuides } from "./knowledge";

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
  });
});
