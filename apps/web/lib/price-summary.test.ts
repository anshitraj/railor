import { describe, expect, it } from "vitest";
import { ageSeconds, rankable, summarizePrices, type SummaryRow } from "./price-summary";

describe("price-summary global completeness parity", () => {
  it("ranks complete live all-in quotes on non-India corridors even when partial=true due to unconfirmed profile", () => {
    const rows: SummaryRow[] = [
      {
        providerSlug: "atlantic-money",
        providerName: "Atlantic Money",
        basis: "live_public",
        recipientAmount: 1171.2,
        feeAmount: 3,
        feeCurrency: "GBP",
        rate: 1.1747,
        partial: true,
        profileAssessment: { status: "unconfirmed", priceApplicable: true },
      },
      {
        providerSlug: "transfergo",
        providerName: "TransferGo",
        basis: "live_public",
        recipientAmount: 1166.5,
        feeAmount: 0.99,
        feeCurrency: "GBP",
        rate: 1.1676,
        partial: true,
        profileAssessment: { status: "unconfirmed", priceApplicable: true },
      },
      {
        providerSlug: "wise",
        providerName: "Wise",
        basis: "live_public",
        recipientAmount: 1169.4,
        feeAmount: 4.12,
        feeCurrency: "GBP",
        rate: 1.1742,
        partial: true,
        profileAssessment: { status: "unconfirmed", priceApplicable: true },
      },
      // Partial published reference must never outrank or enter best.
      {
        providerSlug: "barclays",
        providerName: "Barclays",
        basis: "published",
        recipientAmount: 1175.0,
        feeAmount: 0,
        feeCurrency: "GBP",
        rate: 1.175,
        partial: true,
      },
    ];

    const summary = summarizePrices(
      rows,
      { sourceCurrency: "GBP", destinationCurrency: "EUR", amount: 1000 },
      "https://www.railor.xyz",
    );

    expect(summary.ranked_count).toBe(3);
    expect(summary.best).toEqual({
      provider: "atlantic-money",
      provider_name: "Atlantic Money",
      recipient_amount: 1171.2,
      link: expect.stringContaining("/go/atlantic-money?from=GBP&to=EUR&amount=1000&src=api"),
    });
    expect(summary.lowest_fee).toEqual({
      provider: "transfergo",
      provider_name: "TransferGo",
      fee_amount: 0.99,
      fee_currency: "GBP",
    });
    expect(summary.spread).toEqual({
      amount: 4.7,
      vs_provider: "transfergo",
      vs_provider_name: "TransferGo",
    });
    expect(summary.text).toBe("Atlantic Money delivers 1,171.20 EUR for 1,000.00 GBP, 4.70 EUR more than TransferGo.");
  });

  it("strictly excludes partial published references, rate-only feeds, missing fees, offers, market estimates, and unsupported profiles", () => {
    const excluded: SummaryRow[] = [
      // Partial published schedule
      { providerSlug: "hsbc", providerName: "HSBC", basis: "published", recipientAmount: 19_500, feeAmount: 0, feeCurrency: "USD", rate: 19.5, partial: true },
      // Rate-only live feed (not in COMPLETE_LIVE_PUBLIC_PROVIDERS)
      { providerSlug: "revolut", providerName: "Revolut", basis: "live_public", recipientAmount: 19_480, feeAmount: 0, feeCurrency: "USD", rate: 19.48, partial: true },
      { providerSlug: "nala", providerName: "NALA", basis: "live_public", recipientAmount: 19_470, feeAmount: 0, feeCurrency: "USD", rate: 19.47, partial: true },
      // Live quote missing fee or missing core cost item
      { providerSlug: "wise", providerName: "Wise", basis: "live_public", recipientAmount: 19_400, feeAmount: null, feeCurrency: "USD", rate: 19.4, partial: true },
      { providerSlug: "ria", providerName: "Ria", basis: "live_public", recipientAmount: 19_300, feeAmount: 3, feeCurrency: "USD", rate: 19.35, partial: true, missing: ["Transfer fee not published"] },
      // First-transfer promo
      { providerSlug: "remitly", providerName: "Remitly", basis: "live_public", recipientAmount: 19_600, feeAmount: 0, feeCurrency: "USD", rate: 19.6, partial: false, publicOffer: { kind: "first_transfer" } },
      // Market estimate
      { providerSlug: "sample", providerName: "Sample", basis: "market_estimate", recipientAmount: 19_550, feeAmount: 0, feeCurrency: "USD", rate: 19.55, partial: false },
      // Unsupported profile
      { providerSlug: "instarem", providerName: "Instarem", basis: "live_public", recipientAmount: 19_420, feeAmount: 2, feeCurrency: "USD", rate: 19.46, partial: false, profileAssessment: { status: "not_supported", priceApplicable: false } },
    ];

    for (const row of excluded) {
      expect(rankable(row), row.providerSlug).toBe(false);
    }

    const summary = summarizePrices(
      excluded,
      { sourceCurrency: "USD", destinationCurrency: "MXN", amount: 1000 },
      "https://www.railor.xyz",
    );
    expect(summary.best).toBeNull();
    expect(summary.lowest_fee).toBeNull();
    expect(summary.spread).toBeNull();
    expect(summary.ranked_count).toBe(0);
    expect(summary.text).toContain("No complete everyday price was found");
  });

  it("computes ageSeconds safely for valid, future, and missing timestamps", () => {
    const now = Date.parse("2026-12-19T12:00:00Z");
    expect(ageSeconds("2026-12-19T11:59:15Z", now)).toBe(45);
    expect(ageSeconds("2026-12-19T12:01:00Z", now)).toBe(0);
    expect(ageSeconds(null, now)).toBeNull();
    expect(ageSeconds("not-a-date", now)).toBeNull();
  });
});
