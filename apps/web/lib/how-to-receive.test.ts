import type { MarketCoverageProvider, PriceRow } from "@railor/core";
import { describe, expect, it } from "vitest";
import { howToReceive, receiveGuideForProvider } from "./how-to-receive";

function makeRow(overrides: Partial<PriceRow> & Pick<PriceRow, "providerSlug" | "providerName">): PriceRow {
  return {
    basis: "live_public",
    recipientAmount: 85_000,
    feeAmount: 5,
    feeCurrency: "USD",
    rate: 85.5,
    totalCostPct: 0.45,
    partial: false,
    delivery: "1–2 business days",
    observedAt: "2026-12-03T12:00:00Z",
    source: { label: "Provider", url: "https://example.com/pricing" },
    notes: [],
    ...overrides,
  };
}

describe("receiveGuideForProvider", () => {
  it("explains export collection -> Indian bank settlement for DashX on USD -> INR", () => {
    const dashx = makeRow({
      providerSlug: "dashx",
      providerName: "DashX",
      side: "recipient",
      delivery: "Same business day",
      receipt: "Instant e-FIRA via AD-I partner bank",
      source: { label: "DashX", url: "https://dashx.com/pricing" },
      profileAssessment: {
        status: "documented",
        reasons: [],
        verification: [],
        fees: "Zero FX markup",
        limits: "Verified accounts",
        corridors: "USD to INR",
        settlement: ["Settles INR directly to your linked Indian bank account via IMPS / NEFT"],
        documents: ["PAN card", "Indian bank account + IFSC"],
        purpose: "Export of services",
        priceApplicable: true,
        sources: [{ label: "DashX", url: "https://dashx.com/" }],
        reviewedAt: "2026-11-26",
      },
    });

    const guide = receiveGuideForProvider(dashx, "USD", "INR");
    expect(guide.primaryChannel).toBe("collection");
    expect(guide.accountNeeded).toBe(true);
    expect(guide.accountBadge).toBe("Account with DashX needed");
    expect(guide.whereItLands).toContain("linked Indian bank account");
    expect(guide.paperwork).toContain("e-FIRA");
    expect(guide.corridorNote?.label).toContain("e-FIRA");
    expect(guide.detailsNeeded.some((d) => d.includes("IFSC"))).toBe(true);
    expect(guide.steps).toHaveLength(3);
    expect(guide.steps[1]?.detail).toContain("USD");
  });

  it("explains direct-to-bank receiving with no account needed for Remitly on USD -> INR", () => {
    const remitly = makeRow({
      providerSlug: "remitly",
      providerName: "Remitly",
      side: "payer",
      delivery: "Minutes with Economy/Express",
      source: { label: "Remitly", url: "https://www.remitly.com/" },
    });

    const guide = receiveGuideForProvider(remitly, "USD", "INR");
    expect(guide.primaryChannel).toBe("bank");
    expect(guide.channels).toContain("upi_mobile");
    expect(guide.channels).toContain("cash");
    expect(guide.accountNeeded).toBe(false);
    expect(guide.accountBadge).toBe("No Remitly account needed");
    expect(guide.whereItLands).toContain("INR bank account");
    expect(guide.detailsNeeded.some((d) => d.includes("IFSC"))).toBe(true);
  });

  it("uses SEPA details and SEPA rails for Wise on USD -> EUR", () => {
    const wise = makeRow({
      providerSlug: "wise",
      providerName: "Wise",
      side: "payer",
      delivery: "In seconds",
      source: { label: "Wise", url: "https://wise.com/" },
    });

    const guide = receiveGuideForProvider(wise, "USD", "EUR");
    expect(guide.primaryChannel).toBe("bank");
    expect(guide.channels).toContain("wallet");
    expect(guide.railSummary).toContain("SEPA");
    expect(guide.detailsNeeded.some((d) => d.includes("IBAN"))).toBe(true);
  });
});

describe("howToReceive", () => {
  const dashx = makeRow({ providerSlug: "dashx", providerName: "DashX", side: "recipient", recipientAmount: 85_500 });
  const wiseLive = makeRow({ providerSlug: "wise", providerName: "Wise", side: "payer", recipientAmount: 84_900, basis: "live_public", partial: false });
  const partialSchedule = makeRow({ providerSlug: "xe", providerName: "Xe", side: "payer", recipientAmount: 86_000, basis: "published", partial: true });
  const westernUnion = makeRow({ providerSlug: "western-union", providerName: "Western Union", side: "payer", recipientAmount: 83_500 });
  const candidate: MarketCoverageProvider = {
    providerSlug: "skydo",
    providerName: "Skydo",
    websiteUrl: "https://www.skydo.com",
    category: "Collection",
    currencyMatch: "both",
    lastVerified: "2026-11-26",
  };

  it("groups providers by channel, adds RBI MTSS cash rule on INR, and ranks live quotes ahead of partial published schedules", () => {
    const groups = howToReceive({
      rows: [partialSchedule, wiseLive, dashx, westernUnion],
      candidates: [candidate],
      from: "USD",
      to: "INR",
      receiving: true,
    });

    const collectionGroup = groups.find((g) => g.channel === "collection");
    expect(collectionGroup?.providers.map((p) => p.slug)).toEqual(["dashx", "skydo"]);

    const cashGroup = groups.find((g) => g.channel === "cash");
    expect(cashGroup?.corridorNote?.label).toContain("RBI");
    expect(cashGroup?.corridorNote?.sourceUrl).toContain("rbi.org.in");

    const bankGroup = groups.find((g) => g.channel === "bank");
    expect(bankGroup).toBeDefined();
    const wiseIndex = bankGroup!.providers.findIndex((p) => p.slug === "wise");
    const xeIndex = bankGroup!.providers.findIndex((p) => p.slug === "xe");
    expect(wiseIndex).toBeGreaterThanOrEqual(0);
    expect(xeIndex).toBeGreaterThan(wiseIndex);
  });

  it("hides collection channel when receiving is false (personal send flow)", () => {
    const groups = howToReceive({
      rows: [wiseLive, dashx],
      candidates: [candidate],
      from: "USD",
      to: "INR",
      receiving: false,
    });

    expect(groups.some((g) => g.channel === "collection")).toBe(false);
    expect(groups.some((g) => g.channel === "bank")).toBe(true);
  });
});
